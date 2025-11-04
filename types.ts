export interface LogEntry {
  timestamp: string;
  message: string;
  type: 'info' | 'cat' | 'error' | 'audio' | 'summary';
}

export interface CatObservation {
  timestamp: number;
  behavior: string;
}

export interface CatDetectionResult {
  isCat: boolean;
  behavior: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}