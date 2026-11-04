/**
 * Converts a file to base64 string
 * @param file - The file to convert (File, Blob, or MediaSource)
 * @returns Promise<string> - The base64 encoded string
 */
export const convertFileToBase64 = (file: File | Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = () => {
      const result = reader.result as string;
      // Extract the base64 part (remove data:type;base64, prefix)
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
};

/**
 * Converts a file to base64 string with metadata
 * @param file - The file to convert
 * @returns Promise<{base64: string, mimeType: string, fileName: string}> - Object containing base64 and metadata
 */
export const convertFileToBase64WithMetadata = (
  file: File | Blob
): Promise<{base64: string; mimeType: string; fileName: string}> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      
      // Extract metadata
      const mimeType = file instanceof File ? file.type : 'application/octet-stream';
      const fileName = file instanceof File ? file.name : 'unknown';
      
      resolve({
        base64,
        mimeType,
        fileName
      });
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
};

/**
 * Converts a canvas element to base64
 * @param canvas - The HTMLCanvasElement to convert
 * @param format - The image format (default: 'image/png')
 * @param quality - The image quality for JPEG (0-1, default: 0.92)
 * @returns Promise<string> - The base64 encoded string
 */
export const convertCanvasToBase64 = (
  canvas: HTMLCanvasElement,
  format: string = 'image/png',
  quality: number = 0.92
): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      const base64 = canvas.toDataURL(format, quality);
      const data = base64.split(',')[1];
      resolve(data);
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Converts a video element to base64 by capturing the current frame
 * @param video - The HTMLVideoElement to convert
 * @returns Promise<string> - The base64 encoded string of the current frame
 */
export const convertVideoFrameToBase64 = (video: HTMLVideoElement): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }
      
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL('image/png');
      const data = base64.split(',')[1];
      resolve(data);
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Converts an audio element to base64 by capturing the audio data
 * @param audio - The HTMLAudioElement to convert
 * @returns Promise<string> - The base64 encoded string of the audio data
 */
export const convertAudioToBase64 = (audio: HTMLAudioElement): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      // For audio elements, we need to get the source
      const source = audio.src;
      if (source.startsWith('data:')) {
        // Already base64
        const data = source.split(',')[1];
        resolve(data);
      } else {
        // Need to fetch and convert
        fetch(source)
          .then(response => response.blob())
          .then(blob => convertFileToBase64(blob))
          .then(resolve)
          .catch(reject);
      }
    } catch (error) {
      reject(error);
    }
  });
};
