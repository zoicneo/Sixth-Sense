import React, { useState, useCallback } from 'react';
import type { CatObservation } from '../types';
import LiveAssistant from './LiveAssistant';
import { CatIcon, MicIcon, UploadIcon, ErrorIcon } from './Icons';

const RemoteAssistantPage: React.FC = () => {
    const [observations, setObservations] = useState<CatObservation[] | null>(null);
    const [isAssistantOpen, setIsAssistantOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            processFile(file);
        }
    };

    const processFile = (file: File) => {
        setError(null);
        setFileName(null);
        if (file.type !== 'application/json') {
            setError('Invalid file type. Please upload the "cat-observer-session.json" file.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const text = e.target?.result;
                if (typeof text !== 'string') {
                    throw new Error('Failed to read file content.');
                }
                const data = JSON.parse(text);
                if (Array.isArray(data)) {
                    setObservations(data);
                    setFileName(file.name);
                } else {
                    throw new Error('JSON data is not in the expected format.');
                }
            } catch (err) {
                console.error("Error parsing session file:", err);
                setError("Failed to parse the session file. It might be corrupted or in the wrong format.");
                setObservations(null);
            }
        };
        reader.onerror = () => {
            setError("Failed to read the file.");
            setObservations(null);
        };
        reader.readAsText(file);
    };
    
    const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
    };

    const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        const file = event.dataTransfer.files?.[0];
        if (file) {
            processFile(file);
        }
    };

    return (
        <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col items-center justify-center p-4 font-sans">
            <header className="text-center mb-8">
                <h1 className="text-4xl font-bold text-purple-400 flex items-center justify-center gap-3">
                    <CatIcon /> Remote Assistant
                </h1>
                <p className="text-gray-400 mt-2">Talk to the Cat Observer from anywhere.</p>
            </header>

            <main className="w-full max-w-lg bg-gray-800 rounded-lg shadow-2xl p-8 text-center">
                {!observations ? (
                    <div>
                        <h2 className="text-2xl font-semibold mb-4 text-cyan-300">Load Session Data</h2>
                        <p className="text-gray-400 mb-6">
                            To begin, upload the <code className="bg-gray-900 px-1 py-0.5 rounded">.json</code> file you shared from the main Cat Observer app.
                        </p>

                        <label 
                            htmlFor="session-file"
                            className="w-full flex flex-col items-center justify-center px-6 py-10 border-2 border-dashed border-gray-600 rounded-lg cursor-pointer hover:bg-gray-700 hover:border-cyan-400 transition-colors"
                            onDragOver={handleDragOver}
                            onDrop={handleDrop}
                        >
                            <UploadIcon className="w-12 h-12 text-gray-500 mb-4" />
                            <span className="text-lg font-semibold text-gray-300">Drag & Drop File Here</span>
                            <span className="text-gray-500 mt-1">or click to select a file</span>
                        </label>
                        <input
                            id="session-file"
                            type="file"
                            accept=".json,application/json"
                            className="hidden"
                            onChange={handleFileChange}
                        />

                        {error && (
                            <div className="mt-6 bg-red-800/50 border border-red-600 text-red-300 px-4 py-3 rounded-lg flex items-center gap-3">
                                <ErrorIcon className="w-6 h-6 flex-shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="animate-fade-in">
                        <h2 className="text-2xl font-semibold mb-4 text-green-400">Session Loaded!</h2>
                        <p className="text-gray-400 mb-6">
                            Successfully loaded <code className="bg-gray-900 px-1 py-0.5 rounded">{fileName}</code> with {observations.length} observation(s).
                        </p>
                        <button
                            onClick={() => setIsAssistantOpen(true)}
                            className="w-full px-6 py-4 rounded-full font-bold text-xl flex items-center justify-center gap-3 transition-all duration-300 transform hover:scale-105 bg-purple-600 hover:bg-purple-700 text-white"
                        >
                            <MicIcon /> Launch Assistant
                        </button>
                    </div>
                )}
            </main>
            
            {isAssistantOpen && observations && (
                <LiveAssistant 
                    isOpen={isAssistantOpen} 
                    onClose={() => setIsAssistantOpen(false)}
                    observationContext={observations} 
                />
            )}
        </div>
    );
};

export default RemoteAssistantPage;
