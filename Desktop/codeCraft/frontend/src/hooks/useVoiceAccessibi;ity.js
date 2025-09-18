import { useState, useEffect, useCallback } from 'react';

export const useVoiceAccessibility = () => {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [recognition, setRecognition] = useState(null);

  useEffect(() => {
    // Check for speech recognition support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const speechSynthesis = window.speechSynthesis;
    
    if (SpeechRecognition && speechSynthesis) {
      setIsSupported(true);
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = false;
      recognitionInstance.maxAlternatives = 1;
      setRecognition(recognitionInstance);
    }
  }, []);

  const startVoiceInput = useCallback((onResult, language = 'en') => {
    if (!recognition || !isSupported) {
      throw new Error('Speech recognition not supported');
    }

    return new Promise((resolve, reject) => {
      const languageMap = {
        'en': 'en-US',
        'hi': 'hi-IN',
        'fr': 'fr-FR',
        'es': 'es-ES',
        'de': 'de-DE'
      };

      recognition.lang = languageMap[language] || 'en-US';
      
      const handleResult = (event) => {
        const transcript = event.results[0][0].transcript;
        const confidence = event.results[0][0].confidence;
        
        if (onResult) {
          onResult(transcript, confidence);
        }
        
        setIsListening(false);
        resolve({ transcript, confidence });
      };

      const handleError = (event) => {
        setIsListening(false);
        reject(new Error(event.error));
      };

      const handleEnd = () => {
        setIsListening(false);
      };

      recognition.onresult = handleResult;
      recognition.onerror = handleError;
      recognition.onend = handleEnd;

      try {
        setIsListening(true);
        recognition.start();
      } catch (error) {
        setIsListening(false);
        reject(error);
      }
    });
  }, [recognition, isSupported]);

  const stopVoiceInput = useCallback(() => {
    if (recognition && isListening) {
      recognition.stop();
      setIsListening(false);
    }
  }, [recognition, isListening]);

  const speakText = useCallback((text, language = 'en') => {
    if (!('speechSynthesis' in window)) {
      throw new Error('Speech synthesis not supported');
    }

    return new Promise((resolve, reject) => {
      // Stop any current speech
      speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      
      // Set language and voice
      const voices = speechSynthesis.getVoices();
      const voice = voices.find(v => v.lang.startsWith(language)) || voices[0];
      
      if (voice) {
        utterance.voice = voice;
      }

      utterance.rate = 0.8; // Slightly slower for clarity
      utterance.pitch = 1;
      utterance.volume = 1;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => {
        setIsSpeaking(false);
        resolve();
      };
      utterance.onerror = (event) => {
        setIsSpeaking(false);
        reject(new Error(event.error));
      };

      try {
        speechSynthesis.speak(utterance);
      } catch (error) {
        setIsSpeaking(false);
        reject(error);
      }
    });
  }, []);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window && isSpeaking) {
      speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [isSpeaking]);

  return {
    isSupported,
    isListening,
    isSpeaking,
    startVoiceInput,
    stopVoiceInput,
    speakText,
    stopSpeaking
  };
};
