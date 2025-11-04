import React from 'react';
import type { LogEntry } from '../types';
import { CatIcon, ErrorIcon, InfoIcon, SoundWaveIcon, SummaryIcon } from './Icons';

interface StatusPanelProps {
  log: LogEntry[];
  onGenerateSummary: (period: 'hour' | 'day') => void;
  isSummarizing: boolean;
  hasObservations: boolean;
}

const LogIcon: React.FC<{ type: LogEntry['type'] }> = ({ type }) => {
    switch (type) {
        case 'cat':
            return <CatIcon className="h-5 w-5 text-green-400 flex-shrink-0" />;
        case 'error':
            return <ErrorIcon className="h-5 w-5 text-red-400 flex-shrink-0" />;
        case 'audio':
            return <SoundWaveIcon className="h-5 w-5 text-purple-400 flex-shrink-0" />;
        case 'summary':
            return <SummaryIcon className="h-5 w-5 text-yellow-400 flex-shrink-0" />;
        case 'info':
        default:
            return <InfoIcon className="h-5 w-5 text-cyan-400 flex-shrink-0" />;
    }
};

const StatusPanel: React.FC<StatusPanelProps> = ({ log, onGenerateSummary, isSummarizing, hasObservations }) => {
  return (
    <div className="bg-gray-800 rounded-lg shadow-2xl p-4 flex flex-col h-full max-h-[80vh] lg:max-h-full">
      <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
        <h2 className="text-xl font-bold text-cyan-300">Activity Log</h2>
      </div>
      
      <div className="bg-gray-900/50 p-2 rounded-md mb-4 flex items-center gap-2">
        <p className="text-sm font-semibold text-gray-300 flex-grow">AI Summaries:</p>
        <button
          onClick={() => onGenerateSummary('hour')}
          disabled={isSummarizing || !hasObservations}
          className="px-3 py-1 text-xs font-bold rounded-md bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
        >
          Last Hour
        </button>
        <button
          onClick={() => onGenerateSummary('day')}
          disabled={isSummarizing || !hasObservations}
          className="px-3 py-1 text-xs font-bold rounded-md bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
        >
          Last 24h
        </button>
      </div>

      <div className="flex-grow overflow-y-auto pr-2">
        {log.length === 0 ? (
          <div className="text-center text-gray-500 py-10">
            <p>No activity yet.</p>
            <p>Start observation to begin logging.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {log.map((entry, index) => (
              <li 
                key={index} 
                className={`flex items-start gap-3 text-sm animate-fade-in p-2 -m-2 rounded-lg transition-colors ${
                    index === 0 && entry.type === 'audio' ? 'animate-pulse-wave' : ''
                }`}
              >
                <LogIcon type={entry.type} />
                <div className="flex-grow">
                    <span className="font-mono text-gray-500 mr-2">{entry.timestamp}</span>
                    <span className={`text-gray-200 ${entry.type === 'summary' ? 'italic' : ''}`}>{entry.message}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default StatusPanel;