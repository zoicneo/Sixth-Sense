
import React from 'react';

interface YouTubePlayerProps {
  videoId: string;
}

const YouTubePlayer: React.FC<YouTubePlayerProps> = ({ videoId }) => {
  const embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}`;

  return (
    <div className="bg-gray-800 rounded-lg shadow-2xl p-4 flex flex-col animate-fade-in">
      <h2 className="text-xl font-bold mb-4 border-b border-gray-700 pb-2 text-green-300">Entertainment for the Cat</h2>
      <div className="aspect-video w-full rounded-lg overflow-hidden">
        <iframe
          src={embedUrl}
          title="YouTube video player for cats"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full"
        ></iframe>
      </div>
       <p className="text-xs text-gray-500 mt-2 text-center">A video is playing to keep your furry friend entertained!</p>
    </div>
  );
};

export default YouTubePlayer;
