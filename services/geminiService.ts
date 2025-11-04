import { GoogleGenAI, Type, GenerateContentResponse, LiveSession, LiveServerMessage, Modality } from "@google/genai";
import type { CatObservation, CatDetectionResult } from '../types';

if (!process.env.API_KEY) {
  console.error("API_KEY environment variable not set. Please provide a valid Gemini API key.");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

export const analyzeImageForCat = async (base64Image: string): Promise<CatDetectionResult> => {
  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: base64Image,
              },
            },
            {
              text: 'Analyze this image for a cat. Respond in JSON. If a cat is present, provide its activity and a normalized bounding box. Activity can be: "sleeping", "eating", "playing", "grooming", "walking", "sitting", or "being a cat" if unclear. The bounding box should have "x", "y", "width", "height" properties with values from 0.0 to 1.0. The JSON must have "isCat" (boolean), "behavior" (string), and an optional "boundingBox" object.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCat: {
                type: Type.BOOLEAN,
                description: 'Whether a cat is present in the image.'
              },
              behavior: {
                type: Type.STRING,
                description: 'A description of the cat\'s activity.'
              },
              boundingBox: {
                type: Type.OBJECT,
                properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER }
                },
                nullable: true,
              }
            }
          }
        }
    });

    const jsonString = response.text;
    const result = JSON.parse(jsonString);

    return {
      isCat: result.isCat || false,
      behavior: result.behavior || 'No cat detected.',
      boundingBox: result.boundingBox,
    };
  } catch (error) {
    console.error("Error in analyzeImageForCat:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
        throw new Error("API rate limit exceeded. Observation paused. Please wait a moment before restarting.");
    }
    throw new Error("Failed to communicate with Gemini API for image analysis.");
  }
};

export const analyzeAudioForCatSounds = async (base64Audio: string, mimeType: string): Promise<{ isCatSound: boolean; soundType: string; }> => {
    try {
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [
                    {
                        inlineData: {
                            mimeType,
                            data: base64Audio,
                        },
                    },
                    {
                        text: 'Analyze this audio for cat sounds. Respond in JSON. Is a cat sound present (like a meow or purr)? The JSON must have two keys: "isCatSound" (boolean) and "soundType" (string, e.g., "meow", "purr", "hiss", or "none").',
                    },
                ],
            },
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        isCatSound: {
                            type: Type.BOOLEAN,
                        },
                        soundType: {
                            type: Type.STRING,
                        },
                    },
                },
            },
        });
        const jsonString = response.text;
        const result = JSON.parse(jsonString);
        return {
            isCatSound: result.isCatSound || false,
            soundType: result.soundType || 'none',
        };
    } catch (error) {
        console.error("Error in analyzeAudioForCatSounds:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
            // This is a less critical error, so we provide a softer message.
            // It will appear in the log but won't stop the main observation loop.
            throw new Error("API rate limit exceeded. Skipping one audio check.");
        }
        throw new Error("Failed to communicate with Gemini API for audio analysis.");
    }
};


export const generateActivitySummary = async (observations: CatObservation[]): Promise<string> => {
    if (observations.length === 0) {
        return "There is no activity to summarize.";
    }
    const observationLog = observations.map(o => `- At ${new Date(o.timestamp).toLocaleTimeString()}, the cat was ${o.behavior}.`).join("\n");
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-pro',
            contents: `Please summarize the following cat activity log in a friendly, conversational, and brief paragraph. Here is the log:\n${observationLog}`,
        });
        return response.text;
    } catch (error) {
        console.error("Error in generateActivitySummary:", error);
        throw new Error("Failed to communicate with Gemini API for summary generation.");
    }
};

export const connectToLiveAssistant = (
    systemInstruction: string,
    callbacks: {
        onopen: () => void;
        onmessage: (message: LiveServerMessage) => Promise<void>;
        onerror: (e: ErrorEvent) => void;
        onclose: (e: CloseEvent) => void;
    }
): Promise<LiveSession> => {
    return ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks,
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
            },
            systemInstruction,
            inputAudioTranscription: {},
            outputAudioTranscription: {},
        },
    });
};