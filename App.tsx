import React, { useState, useRef, useCallback, useEffect } from 'react';
import { analyzeImageForCat, analyzeAudioForCatSounds, generateActivitySummary } from './services/geminiService';
import type { LogEntry, CatObservation } from './types';
import CameraFeed from './components/CameraFeed';
import StatusPanel from './components/StatusPanel';
import LiveAssistant from './components/LiveAssistant';
import YouTubePlayer from './components/YouTubePlayer';
import { CatIcon, MicIcon, SoundWaveIcon, StopIcon, VideoIcon, ShareIcon } from './components/Icons';
import RemoteAssistantPage from './components/RemoteAssistantPage';

const CAT_VIDEO_ID = 'xbs7FT7dYfw'; // Videos for Cats to Watch - Birds and Squirrels
const AUDIO_CHUNK_DURATION = 10000; // 10 seconds - Increased to reduce rate limit issues
const IMAGE_ANALYSIS_INTERVAL = 5000; // 5 seconds - Increased to reduce rate limit issues

type BoundingBox = { x: number; y: number; width: number; height: number; };

const App: React.FC = () => {
  const [isObserving, setIsObserving] = useState<boolean>(false);
  const [isCatDetected, setIsCatDetected] = useState<boolean>(false);
  const [status, setStatus] = useState<string>('Ready to start observing.');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [observations, setObservations] = useState<CatObservation[]>([]);
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(false);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [catBoundingBox, setCatBoundingBox] = useState<BoundingBox | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const observerIntervalRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);

  const addLogEntry = (message: string, type: LogEntry['type'] = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    setLog(prevLog => [{ timestamp, message, type }, ...prevLog].slice(0, 100));
  };

  const captureFrameAndAnalyze = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setStatus('Capturing frame...');
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video.readyState < 2) { 
        setStatus('Waiting for video stream...');
        return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const base64Image = canvas.toDataURL('image/jpeg').split(',')[1];
    
    try {
      setStatus('AI is analyzing the frame...');
      const result = await analyzeImageForCat(base64Image);
      
      if (result.isCat) {
        if (!isCatDetected) {
            addLogEntry('Cat has been detected!', 'cat');
            addLogEntry('Playing a special video for the cat.', 'info');
        }
        setIsCatDetected(true);
        setStatus(`Observing cat: ${result.behavior}`);
        setCatBoundingBox(result.boundingBox || null);
        const newObservation = { timestamp: Date.now(), behavior: result.behavior };
        setObservations(prev => [...prev, newObservation]);
      } else {
        if (isCatDetected) {
            addLogEntry('Cat is no longer visible.');
        }
        setIsCatDetected(false);
        setCatBoundingBox(null);
        setStatus('Searching for cat...');
      }
    } catch (err) {
      console.error('Error analyzing image:', err);
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
      setError(`Gemini API Error: ${errorMessage}`);
      addLogEntry(`Failed to analyze frame: ${errorMessage}`, 'error');
      setStatus('Error during analysis. Pausing.');
      setIsObserving(false);
    }
  }, [isCatDetected]);
  
  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });

  const analyzeAudioChunk = useCallback(async () => {
    if (audioChunksRef.current.length === 0) return;
    
    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    audioChunksRef.current = []; // Clear chunks for the next recording
    
    try {
        const base64Audio = await blobToBase64(audioBlob);
        const result = await analyzeAudioForCatSounds(base64Audio, 'audio/webm');
        if (result.isCatSound && result.soundType !== 'none') {
            addLogEntry(`Cat sound detected: ${result.soundType}`, 'audio');
        }
    } catch (err) {
        console.error('Error analyzing audio:', err);
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
        addLogEntry(`Audio analysis failed: ${errorMessage}`, 'error');
    }
  }, []);

  const startAudioMonitoring = useCallback(async () => {
      try {
          audioStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaRecorderRef.current = new MediaRecorder(audioStreamRef.current);
          
          mediaRecorderRef.current.ondataavailable = (event) => {
              audioChunksRef.current.push(event.data);
          };

          mediaRecorderRef.current.onstop = analyzeAudioChunk;

          // Start recording in chunks
          setInterval(() => {
              if (mediaRecorderRef.current?.state === 'recording') {
                  mediaRecorderRef.current.stop();
              }
              if (mediaRecorderRef.current?.state === 'inactive') {
                  mediaRecorderRef.current.start();
              }
          }, AUDIO_CHUNK_DURATION);
          
          mediaRecorderRef.current.start();
          addLogEntry('Audio monitoring started.', 'info');
      } catch (err) {
          console.error("Error accessing microphone:", err);
          addLogEntry("Could not start audio monitoring. Please check microphone permissions.", "error");
      }
  }, [analyzeAudioChunk]);

  const stopAudioMonitoring = useCallback(() => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
      }
      audioStreamRef.current?.getTracks().forEach(track => track.stop());
      mediaRecorderRef.current = null;
      audioStreamRef.current = null;
  }, []);


  useEffect(() => {
    if (isObserving) {
      setError(null);
      addLogEntry('Observation started.');
      observerIntervalRef.current = window.setInterval(captureFrameAndAnalyze, IMAGE_ANALYSIS_INTERVAL); 
      startAudioMonitoring();
    } else {
      if (observerIntervalRef.current) {
        clearInterval(observerIntervalRef.current);
        observerIntervalRef.current = null;
        if (log.length > 0 && log[0].message !== 'Observation stopped.') {
           addLogEntry('Observation stopped.');
        }
      }
      stopAudioMonitoring();
      setStatus('Ready to start observing.');
    }
    return () => {
      if (observerIntervalRef.current) clearInterval(observerIntervalRef.current);
      stopAudioMonitoring();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isObserving, captureFrameAndAnalyze, startAudioMonitoring, stopAudioMonitoring]);

  const toggleObservation = () => {
    setIsObserving(prev => !prev);
  };

  const openAssistant = () => {
    if(isObserving) setIsObserving(false);
    setIsAssistantOpen(true);
  };
  
  const handleGenerateSummary = async (period: 'hour' | 'day') => {
      setIsSummarizing(true);
      addLogEntry(`Generating summary for the last ${period}...`, 'info');
      const now = Date.now();
      const timeLimit = period === 'hour' ? now - 3600 * 1000 : now - 24 * 3600 * 1000;
      const relevantObservations = observations.filter(o => o.timestamp >= timeLimit);

      try {
          const summary = await generateActivitySummary(relevantObservations);
          addLogEntry(summary, 'summary');
      } catch (err) {
          console.error("Failed to generate summary:", err);
          addLogEntry("Sorry, I couldn't generate the summary.", 'error');
      } finally {
          setIsSummarizing(false);
      }
  };

  const handleShareSession = async () => {
    const jsonString = JSON.stringify(observations, null, 2);
    const file = new File([jsonString], 'cat-observer-session.json', { type: 'application/json' });

    if (navigator.share && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                title: 'Cat Observer Session',
                text: 'Cat observation data for remote assistant.',
                files: [file],
            });
            addLogEntry('Session shared successfully.', 'info');
        } catch (error) {
            console.error('Error sharing session:', error);
            addLogEntry('Could not share session file.', 'error');
        }
    } else {
        // Fallback for browsers that don't support Web Share API
        try {
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'cat-observer-session.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            addLogEntry('Session file downloaded. Transfer it to your remote device.', 'info');
        } catch (error) {
            console.error('Error downloading session file:', error);
            addLogEntry('Could not download session file.', 'error');
        }
    }
  };
  
  const isRemoteMode = new URLSearchParams(window.location.search).get('mode') === 'remote';

  if (isRemoteMode) {
      return <RemoteAssistantPage />;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col p-4 font-sans">
      <header className="text-center mb-4">
        <h1 className="text-4xl font-bold text-cyan-400 flex items-center justify-center gap-3">
            <CatIcon /> Gemini Cat Observer
        </h1>
        <p className="text-gray-400">AI-powered feline activity monitoring.</p>
      </header>
      
      {error && (
        <div className="bg-red-800 border border-red-600 text-white px-4 py-3 rounded-lg relative my-4" role="alert">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
           <p className="text-sm mt-1">Please ensure your Gemini API key is correctly configured and that you have not exceeded the usage quota.</p>
        </div>
      )}

      <main className="flex-grow flex flex-col lg:flex-row gap-4">
        <div className="lg:w-2/3 flex flex-col bg-gray-800 rounded-lg shadow-2xl overflow-hidden">
          <div className="relative flex-grow">
            <CameraFeed ref={videoRef} isObserving={isObserving} />
            {isCatDetected && catBoundingBox && videoRef.current && (
              <div
                className="absolute border-2 border-green-400 rounded-md shadow-lg pointer-events-none"
                style={{
                  left: `${catBoundingBox.x * videoRef.current.clientWidth}px`,
                  top: `${catBoundingBox.y * videoRef.current.clientHeight}px`,
                  width: `${catBoundingBox.width * videoRef.current.clientWidth}px`,
                  height: `${catBoundingBox.height * videoRef.current.clientHeight}px`,
                  transition: 'all 0.2s ease-in-out',
                }}
              />
            )}
            <div className="absolute top-2 left-2 bg-black bg-opacity-60 px-3 py-1 rounded-full text-sm font-semibold flex items-center gap-2">
              <p>{status}</p>
              {isObserving && <SoundWaveIcon className="h-4 w-4 text-cyan-300 animate-pulse" />}
            </div>
            {isCatDetected && (
                <div className="absolute bottom-4 right-4 animate-pulse">
                    <CatIcon className="h-12 w-12 text-green-400" />
                </div>
            )}
          </div>
          <div className="p-4 bg-gray-800 border-t border-gray-700 flex items-center justify-center flex-wrap gap-4">
            <button
              onClick={toggleObservation}
              className={`px-6 py-3 rounded-full font-bold text-lg flex items-center gap-3 transition-all duration-300 transform hover:scale-105 ${
                isObserving
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-cyan-500 hover:bg-cyan-600 text-gray-900'
              }`}
            >
              {isObserving ? <><StopIcon /> Stop</> : <><VideoIcon /> Start</>} Observing
            </button>
            <button
              onClick={openAssistant}
              className="px-6 py-3 rounded-full font-bold text-lg flex items-center gap-3 transition-all duration-300 transform hover:scale-105 bg-purple-600 hover:bg-purple-700 text-white disabled:bg-gray-600 disabled:cursor-not-allowed"
              disabled={observations.length === 0}
            >
              <MicIcon /> Talk to Assistant
            </button>
            <button
              onClick={handleShareSession}
              className="px-6 py-3 rounded-full font-bold text-lg flex items-center gap-3 transition-all duration-300 transform hover:scale-105 bg-teal-600 hover:bg-teal-700 text-white disabled:bg-gray-600 disabled:cursor-not-allowed"
              disabled={observations.length === 0}
              title="Share session data for remote assistant"
            >
              <ShareIcon /> Share Session
            </button>
          </div>
        </div>

        <aside className="lg:w-1/3 flex flex-col gap-4">
            {isCatDetected && <YouTubePlayer videoId={CAT_VIDEO_ID} />}
            <StatusPanel log={log} onGenerateSummary={handleGenerateSummary} isSummarizing={isSummarizing} hasObservations={observations.length > 0} />
        </aside>
      </main>

      <canvas ref={canvasRef} className="hidden"></canvas>
      
      {isAssistantOpen && (
        <LiveAssistant 
          isOpen={isAssistantOpen} 
          onClose={() => setIsAssistantOpen(false)}
          observationContext={observations} 
        />
      )}
    </div>
  );
};

export default App;