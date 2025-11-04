
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { connectToLiveAssistant } from '../services/geminiService';
import type { CatObservation } from '../types';
import { decode, encode } from '../utils/audioUtils';
import { MicIcon, StopCircleIcon, XIcon } from './Icons';
import type { LiveServerMessage, LiveSession, Blob } from '@google/genai';

interface LiveAssistantProps {
  isOpen: boolean;
  onClose: () => void;
  observationContext: CatObservation[];
}

// Custom Audio decoding function as per documentation
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length;
  const buffer = ctx.createBuffer(1, frameCount, 24000);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}


const LiveAssistant: React.FC<LiveAssistantProps> = ({ isOpen, onClose, observationContext }) => {
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [userTranscript, setUserTranscript] = useState('');
  const [modelTranscript, setModelTranscript] = useState('');
  const [history, setHistory] = useState<{ user: string; model: string }[]>([]);

  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const createBlob = (data: Float32Array): Blob => {
    const l = data.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
        int16[i] = data[i] * 32768;
    }
    return {
        data: encode(new Uint8Array(int16.buffer)),
        mimeType: 'audio/pcm;rate=16000',
    };
  };

  const processAudioChunk = async (base64EncodedAudioString: string) => {
    if (!outputAudioContextRef.current) {
        // FIX: Cast window to `any` to allow access to `webkitAudioContext` for cross-browser compatibility.
        outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const audioContext = outputAudioContextRef.current;
    nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioContext.currentTime);

    const audioBuffer = await decodeAudioData(decode(base64EncodedAudioString), audioContext);
    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);

    source.addEventListener('ended', () => {
        audioSourcesRef.current.delete(source);
    });
    
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += audioBuffer.duration;
    audioSourcesRef.current.add(source);
  };
  
  const stopAllPlayback = () => {
    for (const source of audioSourcesRef.current.values()) {
        source.stop();
    }
    audioSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  };

  const startSession = useCallback(async () => {
    if (isSessionActive || isConnecting) return;
    
    setIsConnecting(true);
    setHistory([]);
    setUserTranscript('');
    setModelTranscript('');

    const contextSummary = observationContext.length > 0
        ? `Here is a summary of the cat's recent activity: ${observationContext.slice(-15).map(o => `at ${new Date(o.timestamp).toLocaleTimeString()}, the cat was ${o.behavior}`).join('; ')}.`
        : "No cat activity has been observed yet.";
    
    const systemInstruction = `You are a friendly and helpful cat observation support agent. You have access to a log of the cat's activities. The user will ask you questions about the cat. Use the provided activity log to answer them. Start by greeting the user and giving a brief, conversational summary of the cat's activity based on the log. ${contextSummary} Then, ask how you can help. Wait for the user's question. Keep responses concise.`;

    try {
        mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        sessionPromiseRef.current = connectToLiveAssistant(systemInstruction, {
            onopen: () => {
                setIsConnecting(false);
                setIsSessionActive(true);
                // FIX: Cast window to `any` to allow access to `webkitAudioContext` for cross-browser compatibility.
                audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                const source = audioContextRef.current.createMediaStreamSource(mediaStreamRef.current!);
                scriptProcessorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
                
                scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
                    const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                    const pcmBlob = createBlob(inputData);
                    sessionPromiseRef.current?.then((session) => {
                        session.sendRealtimeInput({ media: pcmBlob });
                    });
                };

                source.connect(scriptProcessorRef.current);
                scriptProcessorRef.current.connect(audioContextRef.current.destination);
            },
            onmessage: async (message: LiveServerMessage) => {
              if (message.serverContent?.outputTranscription) {
                setModelTranscript(prev => prev + message.serverContent.outputTranscription.text);
              }
              if (message.serverContent?.inputTranscription) {
                setUserTranscript(prev => prev + message.serverContent.inputTranscription.text);
              }
              if (message.serverContent?.turnComplete) {
                setHistory(prev => [...prev, { user: userTranscript, model: modelTranscript }]);
                setUserTranscript('');
                setModelTranscript('');
              }

              const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
              if (audioData) {
                  await processAudioChunk(audioData);
              }
              if(message.serverContent?.interrupted) {
                  stopAllPlayback();
              }
            },
            onerror: (e) => {
                console.error('Live session error:', e);
                setIsSessionActive(false);
                setIsConnecting(false);
            },
            onclose: () => {
                setIsSessionActive(false);
                setIsConnecting(false);
            },
        });
        await sessionPromiseRef.current;
    } catch (err) {
        console.error('Failed to start session:', err);
        setIsConnecting(false);
    }
  }, [isSessionActive, isConnecting, observationContext, userTranscript, modelTranscript]);

  const stopSession = useCallback(async () => {
    if (!isSessionActive && !isConnecting) return;

    if (sessionPromiseRef.current) {
        try {
            const session = await sessionPromiseRef.current;
            session.close();
        } catch (err) {
            console.error("Error closing session:", err);
        }
    }
    
    stopAllPlayback();
    
    if (scriptProcessorRef.current) {
        scriptProcessorRef.current.disconnect();
        scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
        await audioContextRef.current.close();
        audioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
        await outputAudioContextRef.current.close();
        outputAudioContextRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    mediaStreamRef.current = null;
    sessionPromiseRef.current = null;
    
    setIsSessionActive(false);
    setIsConnecting(false);
    setUserTranscript('');
    setModelTranscript('');
  }, [isSessionActive, isConnecting]);

  useEffect(() => {
    if (isOpen) {
      startSession();
    } else {
      stopSession();
    }
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-2xl shadow-xl w-full max-w-2xl h-[80vh] flex flex-col p-6 relative animate-fade-in">
        <button onClick={() => { stopSession(); onClose(); }} className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors">
          <XIcon />
        </button>
        <h2 className="text-2xl font-bold text-center mb-4 text-purple-400">Live Assistant</h2>
        
        <div className="flex-grow overflow-y-auto pr-2 space-y-4">
          {history.map((turn, index) => (
            <React.Fragment key={index}>
              <p><strong className="text-cyan-400">You:</strong> {turn.user}</p>
              <p><strong className="text-purple-400">Assistant:</strong> {turn.model}</p>
            </React.Fragment>
          ))}
          {userTranscript && <p><strong className="text-cyan-400">You:</strong> {userTranscript}</p>}
          {modelTranscript && <p><strong className="text-purple-400">Assistant:</strong> {modelTranscript}</p>}
        </div>

        <div className="pt-4 border-t border-gray-700 flex items-center justify-center flex-col">
            <div className="mb-4">
                {isConnecting ? 'Connecting...' : (isSessionActive ? 'Listening...' : 'Ready to talk')}
            </div>
          <button
            onClick={isSessionActive ? stopSession : startSession}
            disabled={isConnecting}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-colors duration-300 ${
              isSessionActive ? 'bg-red-600 hover:bg-red-700' : 'bg-purple-600 hover:bg-purple-700'
            } disabled:bg-gray-500`}
          >
            {isSessionActive ? <StopCircleIcon /> : <MicIcon />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LiveAssistant;
