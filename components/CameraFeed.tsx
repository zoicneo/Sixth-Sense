
import React, { useEffect, forwardRef, useState } from 'react';
import { CameraOffIcon } from './Icons';

interface CameraFeedProps {
    isObserving: boolean;
}

const CameraFeed = forwardRef<HTMLVideoElement, CameraFeedProps>((props, ref) => {
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const enableStream = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ 
                    video: {
                        width: { ideal: 1280 },
                        height: { ideal: 720 }
                    }
                });
                if (ref && 'current' in ref && ref.current) {
                    ref.current.srcObject = stream;
                }
            } catch (err) {
                console.error("Error accessing camera: ", err);
                setError("Camera access was denied. Please allow camera permissions in your browser settings to use this app.");
            }
        };

        enableStream();

        return () => {
            if (ref && 'current' in ref && ref.current && ref.current.srcObject) {
                const stream = ref.current.srcObject as MediaStream;
                stream.getTracks().forEach(track => track.stop());
            }
        };
    }, [ref]);

    if (error) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gray-900 p-4">
                <CameraOffIcon className="w-16 h-16 text-red-500 mb-4" />
                <h3 className="text-xl font-semibold text-red-400">Camera Error</h3>
                <p className="text-gray-300 text-center max-w-md mt-2">{error}</p>
            </div>
        );
    }
    
    return (
        <video
            ref={ref}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
        />
    );
});

CameraFeed.displayName = 'CameraFeed';

export default CameraFeed;
