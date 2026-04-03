/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { Upload, Camera, Sparkles, Download, RefreshCw, User, Briefcase, ShieldCheck, X, Check, Undo2, Redo2, Save, Bookmark, Trash2, Share, Star, ThumbsUp, ThumbsDown, ChevronRight, Plus } from "lucide-react";
import Cropper, { Area } from 'react-easy-crop';

interface Preset {
  id: string;
  name: string;
  transparentBackground: boolean;
  blurBackground: boolean;
  blazerStyle: string;
  lightingStyle: string;
  backgroundStyle: string;
  customPrompt: string;
  selectedModel: string;
}

interface HistoryState {
  sourceImage: string | null;
  transparentBackground: boolean;
  blurBackground: boolean;
  blazerStyle: string;
  lightingStyle: string;
  backgroundStyle: string;
  customPrompt: string;
}

// Initialize Gemini AI
// Note: process.env.GEMINI_API_KEY is injected by the environment
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export default function App() {
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [variationCount, setVariationCount] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [blurBackground, setBlurBackground] = useState(false);
  const [blazerStyle, setBlazerStyle] = useState('modern fitted blazer');
  const [lightingStyle, setLightingStyle] = useState('studio lighting');
  const [backgroundStyle, setBackgroundStyle] = useState('studio');
  const [customPrompt, setCustomPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash-image');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStep, setGenerationStep] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('none');
  const [imageToCrop, setImageToCrop] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [showPresets, setShowPresets] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isFeedbackSubmitted, setIsFeedbackSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Initialize history with default state
  useEffect(() => {
    const initialState: HistoryState = {
      sourceImage: null,
      transparentBackground: false,
      blurBackground: false,
      blazerStyle: 'modern fitted blazer',
      lightingStyle: 'studio lighting',
      backgroundStyle: 'studio',
      customPrompt: '',
    };
    setHistory([initialState]);
    setHistoryIndex(0);

    // Load presets from localStorage
    const savedPresets = localStorage.getItem('headshot-presets');
    if (savedPresets) {
      try {
        setPresets(JSON.parse(savedPresets));
      } catch (e) {
        console.error("Failed to parse presets", e);
      }
    }
  }, []);

  const savePreset = () => {
    if (!presetName.trim()) return;
    const newPreset: Preset = {
      id: Date.now().toString(),
      name: presetName.trim(),
      transparentBackground,
      blurBackground,
      blazerStyle,
      lightingStyle,
      backgroundStyle,
      customPrompt,
      selectedModel,
    };
    const updatedPresets = [...presets, newPreset];
    setPresets(updatedPresets);
    localStorage.setItem('headshot-presets', JSON.stringify(updatedPresets));
    setPresetName('');
  };

  const loadPreset = (preset: Preset) => {
    setTransparentBackground(preset.transparentBackground);
    setBlurBackground(preset.blurBackground);
    setBlazerStyle(preset.blazerStyle);
    setLightingStyle(preset.lightingStyle);
    setBackgroundStyle(preset.backgroundStyle);
    setCustomPrompt(preset.customPrompt);
    setSelectedModel(preset.selectedModel);
    pushToHistory({
      transparentBackground: preset.transparentBackground,
      blurBackground: preset.blurBackground,
      blazerStyle: preset.blazerStyle,
      lightingStyle: preset.lightingStyle,
      backgroundStyle: preset.backgroundStyle,
      customPrompt: preset.customPrompt,
    });
  };

  const deletePreset = (id: string) => {
    const updatedPresets = presets.filter(p => p.id !== id);
    setPresets(updatedPresets);
    localStorage.setItem('headshot-presets', JSON.stringify(updatedPresets));
  };

  const pushToHistory = (newState: Partial<HistoryState>) => {
    setHistory(prev => {
      const currentBase = prev[historyIndex] || {
        sourceImage: null,
        transparentBackground: false,
        blurBackground: false,
        blazerStyle: 'modern fitted blazer',
        lightingStyle: 'studio lighting',
        backgroundStyle: 'studio',
        customPrompt: '',
      };
      const updatedState = { ...currentBase, ...newState } as HistoryState;
      const newHistory = prev.slice(0, historyIndex + 1);
      return [...newHistory, updatedState];
    });
    setHistoryIndex(prev => prev + 1);
  };

  const generatedImage = generatedImages[selectedImageIndex] || null;

  const undo = () => {
    if (historyIndex > 0) {
      const prevState = history[historyIndex - 1];
      applyHistoryState(prevState);
      setHistoryIndex(historyIndex - 1);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      const nextState = history[historyIndex + 1];
      applyHistoryState(nextState);
      setHistoryIndex(historyIndex + 1);
    }
  };

  const applyHistoryState = (state: HistoryState) => {
    setSourceImage(state.sourceImage);
    setTransparentBackground(state.transparentBackground);
    setBlurBackground(state.blurBackground);
    setBlazerStyle(state.blazerStyle);
    setLightingStyle(state.lightingStyle);
    setBackgroundStyle(state.backgroundStyle);
    setCustomPrompt(state.customPrompt);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setIsCameraOpen(true);
        setError(null);
      }
    } catch (err) {
      console.error("Camera error:", err);
      setError("Could not access camera. Please check permissions.");
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (countdown !== null) return;
    
    setCountdown(3);
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev === 1) {
          clearInterval(timer);
          setTimeout(() => {
            if (videoRef.current) {
              const canvas = document.createElement('canvas');
              canvas.width = videoRef.current.videoWidth;
              canvas.height = videoRef.current.videoHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(videoRef.current, 0, 0);
                const dataUrl = canvas.toDataURL('image/jpeg');
                setImageToCrop(dataUrl);
                setGeneratedImages([]);
                setSelectedImageIndex(0);
                stopCamera();
                setCountdown(null);
              }
            }
          }, 100);
          return null;
        }
        return prev ? prev - 1 : null;
      });
    }, 1000);
  };

  const handleFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setImageToCrop(reader.result as string);
        setGeneratedImages([]);
        setSelectedImageIndex(0);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const getCroppedImg = async () => {
    if (!imageToCrop || !croppedAreaPixels) return;

    const image = new Image();
    image.src = imageToCrop;
    await new Promise((resolve) => (image.onload = resolve));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    canvas.width = croppedAreaPixels.width;
    canvas.height = croppedAreaPixels.height;

    ctx.drawImage(
      image,
      croppedAreaPixels.x,
      croppedAreaPixels.y,
      croppedAreaPixels.width,
      croppedAreaPixels.height,
      0,
      0,
      croppedAreaPixels.width,
      croppedAreaPixels.height
    );

    const base64Image = canvas.toDataURL('image/jpeg');
    setSourceImage(base64Image);
    pushToHistory({ sourceImage: base64Image });
    setImageToCrop(null);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const generateHeadshot = async () => {
    if (!sourceImage) return;

    setIsGenerating(true);
    setGenerationProgress(0);
    setGenerationStep('Initializing AI engine...');
    setGeneratedImages([]);
    setSelectedImageIndex(0);
    setError(null);

    // Simulate progress steps
    const steps = [
      { label: 'Analyzing facial features...', target: 15 },
      { label: 'Optimizing lighting and shadows...', target: 30 },
      { label: 'Applying professional attire...', target: 45 },
      { label: 'Refining skin textures and details...', target: 60 },
      { label: 'Finalizing high-resolution output...', target: 80 },
      { label: 'Generating variations...', target: 95 },
    ];

    let currentStepIndex = 0;
    const progressInterval = setInterval(() => {
      setGenerationProgress(prev => {
        const target = steps[currentStepIndex]?.target || 95;
        if (prev < target) {
          return prev + 1;
        }
        if (currentStepIndex < steps.length - 1) {
          currentStepIndex++;
          setGenerationStep(steps[currentStepIndex].label);
        }
        return prev;
      });
    }, 150);

    try {
      // Extract base64 data and mime type
      const base64Data = sourceImage.split(',')[1];
      const mimeType = sourceImage.split(',')[0].split(':')[1].split(';')[0];

      // Validation Step
      setGenerationStep('Validating source image...');
      const validationResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-preview',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType,
              },
            },
            {
              text: "Analyze this image for a professional headshot. Return a JSON object with: { 'isValid': boolean, 'reason': string | null }. Reasons could be 'Face not detected', 'Image too blurry', 'Poor lighting', 'Multiple people detected', or null if valid.",
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
        }
      });
      
      const validationResult = JSON.parse(validationResponse.text || "{}");
      if (validationResult.isValid === false) {
        throw new Error(validationResult.reason || "Image is not suitable for a headshot.");
      }

      // Check for API key if using advanced models
      if (selectedModel === 'gemini-3-pro-image-preview' || selectedModel === 'gemini-3.1-flash-image-preview') {
        // @ts-ignore - window.aistudio is injected
        const hasKey = await window.aistudio.hasSelectedApiKey();
        if (!hasKey) {
          // @ts-ignore
          await window.aistudio.openSelectKey();
        }
      }

      const getBackgroundDescription = () => {
        if (transparentBackground) return "on a transparent background, isolated subject, no background elements";
        
        const styles = {
          'studio': "clean professional studio background, soft neutral tones, minimal and distraction-free, high-end photography studio setting, perfectly even lighting",
          'gradient': "professional soft gradient background with subtle color transitions, elegant and modern, smooth blending of professional tones, sophisticated color depth",
          'pattern': "subtle professional geometric pattern background, low contrast, sophisticated architectural or corporate texture, modern business aesthetic, high-end corporate office vibe",
          'abstract art': "sophisticated abstract art background with soft professional colors and shapes, creative yet corporate, artistic bokeh and soft shapes, high-end editorial style"
        };
        
        let styleDesc = styles[backgroundStyle as keyof typeof styles] || styles['studio'];
        
        if (blurBackground) {
          styleDesc += ", with a professional bokeh effect, highly blurred background, shallow depth of field, sharp focus on the subject only";
        }
        
        return styleDesc;
      };

      const backgroundPrompt = getBackgroundDescription();

      const basePrompt = `A professional headshot of the person in the image, ${backgroundPrompt}, sharp focus, ${lightingStyle}, subtle smile, direct eye contact, wearing a ${blazerStyle}, minimal jewelry, highly detailed skin texture, photorealistic, 85mm lens, shallow depth of field, LinkedIn profile style, ultra high resolution, corporate and trustworthy appearance. Maintain the facial features and identity of the person in the source image perfectly. ${customPrompt}`;

      const newGeneratedImages: string[] = [];

      // Generate variations
      for (let i = 0; i < variationCount; i++) {
        setGenerationStep(`Generating variation ${i + 1} of ${variationCount}...`);
        
        // Add slight variation to prompt for each generation to ensure diversity
        const variationPrompt = variationCount > 1 
          ? `${basePrompt} (Variation ${i + 1}: slightly different angle and expression)`
          : basePrompt;

        const response = await ai.models.generateContent({
          model: selectedModel,
          contents: {
            parts: [
              {
                inlineData: {
                  data: base64Data,
                  mimeType: mimeType,
                },
              },
              {
                text: variationPrompt,
              },
            ],
          },
        });

        let foundImage = false;
        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            const generatedBase64 = part.inlineData.data;
            newGeneratedImages.push(`data:image/png;base64,${generatedBase64}`);
            foundImage = true;
            break;
          }
        }

        if (!foundImage) {
          throw new Error(`Variation ${i + 1} failed to generate.`);
        }
        
        setGenerationProgress(80 + ((i + 1) / variationCount) * 20);
      }

      clearInterval(progressInterval);
      setGenerationProgress(100);
      setGenerationStep('Headshots ready!');
      setGeneratedImages(newGeneratedImages);
      setSelectedImageIndex(0);

    } catch (err: any) {
      clearInterval(progressInterval);
      console.error("Generation error:", err);
      setError(err.message || "Failed to generate headshots. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const [showDownloadOptions, setShowDownloadOptions] = useState(false);

  const downloadImage = (format: 'png' | 'jpeg' = 'png', scale: number = 1) => {
    if (!generatedImage) return;
    
    // Apply filter to canvas for download
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = generatedImage;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (selectedFilter !== 'none') {
          ctx.filter = getFilterCSS(selectedFilter);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const link = document.createElement('a');
        const mimeType = `image/${format}`;
        link.href = canvas.toDataURL(mimeType, format === 'jpeg' ? 0.9 : undefined);
        link.download = `professional-headshot-${selectedFilter}-${scale}x.${format === 'jpeg' ? 'jpg' : 'png'}`;
        link.click();
        setShowDownloadOptions(false);
      }
    };
  };

  const handleShare = async () => {
    if (!generatedImage) return;

    const shareData = {
      title: 'My Professional AI Headshot',
      text: 'Check out my new professional headshot generated with HeadshotAI!',
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        setShowShareMenu(!showShareMenu);
      }
    } catch (err) {
      console.error("Share error:", err);
      setShowShareMenu(!showShareMenu);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const submitFeedback = () => {
    // In a real app, this would send data to a backend or Firebase
    console.log("Feedback submitted:", { rating, comment: feedbackComment, variationIndex: selectedImageIndex });
    setIsFeedbackSubmitted(true);
    
    // Reset after some time or show a thank you message
    setTimeout(() => {
      setIsFeedbackSubmitted(false);
      setRating(0);
      setFeedbackComment('');
    }, 5000);
  };

  const getFilterCSS = (filter: string) => {
    switch (filter) {
      case 'vintage': return 'sepia(0.5) contrast(1.1) brightness(0.9) hue-rotate(-10deg)';
      case 'bw': return 'grayscale(1) contrast(1.2)';
      case 'sepia': return 'sepia(1) contrast(0.9)';
      case 'vivid': return 'saturate(1.5) contrast(1.1)';
      default: return 'none';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-indigo-100">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-200">
              <Camera size={22} />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">Headshot<span className="text-indigo-600">AI</span></span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1">
              <button 
                onClick={undo}
                disabled={historyIndex <= 0}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition-all hover:bg-white hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-600"
                title="Undo"
              >
                <Undo2 size={18} />
              </button>
              <button 
                onClick={redo}
                disabled={historyIndex >= history.length - 1}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition-all hover:bg-white hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-600"
                title="Redo"
              >
                <Redo2 size={18} />
              </button>
            </div>
            <nav className="hidden md:block">
            <ul className="flex gap-8 text-sm font-medium text-slate-600">
              <li className="hover:text-indigo-600 cursor-pointer transition-colors">How it works</li>
              <li className="hover:text-indigo-600 cursor-pointer transition-colors">Pricing</li>
              <li className="hover:text-indigo-600 cursor-pointer transition-colors">Enterprise</li>
            </ul>
          </nav>
          <button className="rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-all hover:bg-slate-800 active:scale-95">
            Sign In
          </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <AnimatePresence>
          {imageToCrop && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 p-4 backdrop-blur-sm"
            >
              <div className="relative flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 p-6">
                  <h3 className="text-xl font-bold text-slate-900">Crop your photo</h3>
                  <button 
                    onClick={() => setImageToCrop(null)}
                    className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X size={24} />
                  </button>
                </div>
                
                <div className="relative flex-1 bg-slate-50">
                  <Cropper
                    image={imageToCrop}
                    crop={crop}
                    zoom={zoom}
                    aspect={4 / 5}
                    onCropChange={setCrop}
                    onCropComplete={onCropComplete}
                    onZoomChange={setZoom}
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 p-6">
                  <div className="flex flex-1 items-center gap-4">
                    <span className="text-sm font-medium text-slate-500">Zoom</span>
                    <input
                      type="range"
                      value={zoom}
                      min={1}
                      max={3}
                      step={0.1}
                      aria-labelledby="Zoom"
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="h-1.5 w-full max-w-xs cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                    />
                  </div>
                  <button 
                    onClick={getCroppedImg}
                    className="flex items-center gap-2 rounded-full bg-indigo-600 px-8 py-3 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 active:scale-95"
                  >
                    <Check size={20} />
                    Confirm Crop
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hero Section */}
        <div className="mb-16 text-center">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl"
          >
            Your Professional <span className="text-indigo-600">First Impression</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mx-auto max-w-2xl text-lg text-slate-600"
          >
            Transform any casual photo into a studio-quality professional headshot in seconds. Perfect for LinkedIn, resumes, and corporate profiles.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-10 flex flex-wrap justify-center gap-4"
          >
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-full bg-indigo-600 px-8 py-4 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 active:scale-95"
            >
              <Upload size={20} />
              Upload Photo
            </button>
            <button 
              onClick={startCamera}
              className="flex items-center gap-2 rounded-full bg-white px-8 py-4 font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-slate-50 active:scale-95"
            >
              <Camera size={20} />
              Take Photo
            </button>
          </motion.div>
        </div>

        <div className="grid gap-12 lg:grid-cols-2">
          {/* Upload Section */}
          <section>
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                <span className="text-sm font-bold">1</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">Upload your photo</h2>
            </div>

            <motion.div 
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onClick={() => !isCameraOpen && fileInputRef.current?.click()}
              whileHover={!isCameraOpen ? { scale: 1.005, borderColor: '#6366f1', backgroundColor: '#f8fafc' } : {}}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className={`relative flex min-h-[400px] cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed transition-all ${
                isDragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'
              } ${isCameraOpen ? 'border-none p-0' : ''}`}
            >
              <input 
                type="file"
                ref={fileInputRef}
                onChange={onFileChange}
                accept="image/*"
                className="hidden"
              />
              
              {isCameraOpen ? (
                <div className="relative h-full w-full overflow-hidden rounded-3xl bg-black">
                  <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    className="h-full w-full object-cover"
                  />
                  
                  <AnimatePresence>
                    {countdown !== null && (
                      <motion.div 
                        initial={{ scale: 2, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[2px] z-10"
                      >
                        <span className="text-8xl font-black text-white drop-shadow-2xl">{countdown}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-4 px-4 z-20">
                    <button 
                      onClick={(e) => { e.stopPropagation(); stopCamera(); }}
                      disabled={countdown !== null}
                      className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-all hover:bg-white/30 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <X size={24} />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); capturePhoto(); }}
                      disabled={countdown !== null}
                      className={`flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-900 shadow-xl transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-95 disabled:cursor-not-allowed`}
                    >
                      <div className="h-10 w-10 rounded-full border-2 border-slate-900" />
                    </button>
                  </div>
                </div>
              ) : sourceImage ? (
                <div className="relative h-full w-full p-4">
                  <img 
                    src={sourceImage} 
                    alt="Source" 
                    className="h-full w-full rounded-2xl object-cover shadow-sm"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity hover:opacity-100 rounded-2xl">
                    <p className="font-semibold text-white">Click or drag to replace</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center p-8 text-center">
                  <motion.div 
                    initial={false}
                    animate={isDragging ? { y: -5, scale: 1.1 } : { y: 0, scale: 1 }}
                    className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"
                  >
                    <Upload size={32} />
                  </motion.div>
                  <p className="mb-2 text-lg font-semibold text-slate-900">
                    {isDragging ? 'Drop your photo here' : 'Drag & drop your photo'}
                  </p>
                  <p className="text-sm text-slate-500">
                    Supports JPG, PNG (Max 10MB)
                  </p>
                  <div className="mt-6 flex gap-3">
                    <button className="rounded-full border border-slate-200 bg-white px-6 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50">
                      Browse Files
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); startCamera(); }}
                      className="flex items-center gap-2 rounded-full bg-indigo-600 px-6 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-500"
                    >
                      <Camera size={16} />
                      Use Camera
                    </button>
                  </div>
                </div>
              )}
            </motion.div>

            <div className="mt-8 flex flex-wrap gap-4">
              <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
                <ShieldCheck size={14} className="text-green-500" />
                Privacy Protected
              </div>
              <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
                <User size={14} className="text-blue-500" />
                Identity Preserved
              </div>
              <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
                <Briefcase size={14} className="text-amber-500" />
                Corporate Ready
              </div>
            </div>
          </section>

          {/* Result Section */}
          <section>
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                  <span className="text-sm font-bold">2</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">AI Generation</h2>
              </div>
              
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowPresets(!showPresets)}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all shadow-sm ring-1 ring-slate-200 ${
                    showPresets ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark size={14} />
                  Presets
                </button>
                <div className="flex items-center gap-2 rounded-lg bg-slate-100 p-1">
                  {[1, 2, 4].map((count) => (
                    <button
                      key={count}
                      onClick={() => setVariationCount(count)}
                      className={`px-3 py-1 text-xs font-bold transition-all rounded-md ${
                        variationCount === count 
                          ? 'bg-white text-indigo-600 shadow-sm' 
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {count}x
                    </button>
                  ))}
                </div>
                
                {generatedImage && (
                  <div className="flex flex-wrap items-center gap-4">
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input 
                      type="checkbox" 
                      className="peer sr-only" 
                      checked={transparentBackground}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setTransparentBackground(val);
                        if (val) {
                          setBlurBackground(false);
                          pushToHistory({ transparentBackground: val, blurBackground: false });
                        } else {
                          pushToHistory({ transparentBackground: val });
                        }
                      }}
                    />
                    <div className="peer h-5 w-9 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-4 after:w-4 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none"></div>
                    <span className="ml-2 text-xs font-medium text-slate-600">Transparent</span>
                  </label>

                  <label className={`relative inline-flex cursor-pointer items-center ${transparentBackground ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    <input 
                      type="checkbox" 
                      className="peer sr-only" 
                      checked={blurBackground}
                      disabled={transparentBackground}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setBlurBackground(val);
                        pushToHistory({ blurBackground: val });
                      }}
                    />
                    <div className="peer h-5 w-9 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-4 after:w-4 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none"></div>
                    <span className="ml-2 text-xs font-medium text-slate-600">Blur</span>
                  </label>

                  <div className="flex items-center gap-2 rounded-full bg-slate-100 p-1">
                    {['modern fitted blazer', 'navy blue blazer', 'charcoal grey blazer'].map((style) => (
                      <button
                        key={style}
                        onClick={() => {
                          setBlazerStyle(style);
                          pushToHistory({ blazerStyle: style });
                        }}
                        title={style.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                        className={`h-6 w-6 rounded-full transition-all ${
                          blazerStyle === style 
                            ? 'bg-indigo-600 shadow-sm' 
                            : 'bg-transparent hover:bg-slate-200'
                        }`}
                        style={{
                          backgroundColor: style.includes('navy') ? '#1e3a8a' : style.includes('charcoal') ? '#374151' : undefined
                        }}
                      >
                        {style === 'modern fitted blazer' && blazerStyle !== style && <div className="mx-auto h-3 w-3 rounded-full bg-slate-400" />}
                      </button>
                    ))}
                  </div>

                  <select 
                    value={lightingStyle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLightingStyle(val);
                      pushToHistory({ lightingStyle: val });
                    }}
                    className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="studio lighting">Studio</option>
                    <option value="natural outdoor light">Natural</option>
                    <option value="dramatic effect lighting">Dramatic</option>
                  </select>

                  <select 
                    value={backgroundStyle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBackgroundStyle(val);
                      pushToHistory({ backgroundStyle: val });
                    }}
                    disabled={transparentBackground}
                    className={`rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-indigo-600 ${transparentBackground ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <option value="studio">Studio BG</option>
                    <option value="gradient">Gradient BG</option>
                    <option value="pattern">Pattern BG</option>
                    <option value="abstract art">Abstract BG</option>
                  </select>

                  <select 
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="gemini-2.5-flash-image">Flash (Fast)</option>
                    <option value="gemini-3.1-flash-image-preview">Flash (HQ)</option>
                    <option value="gemini-3-pro-image-preview">Pro (Best)</option>
                  </select>

                  <button 
                    onClick={() => setShowPresets(true)}
                    className="flex h-8 items-center gap-2 rounded-lg bg-white px-3 text-xs font-bold text-slate-600 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-slate-50"
                    title="Save current settings as preset"
                  >
                    <Save size={14} />
                    Save Preset
                  </button>
                  
                  <div className="relative">
                    <AnimatePresence>
                      {showPresets && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute bottom-full right-0 mb-2 w-80 rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-slate-200 z-[60]"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <div>
                              <h3 className="text-sm font-bold text-slate-900">Style Presets</h3>
                              <p className="text-[10px] text-slate-500">Save and reuse your favorite looks</p>
                            </div>
                            <button onClick={() => setShowPresets(false)} className="text-slate-400 hover:text-slate-600">
                              <X size={18} />
                            </button>
                          </div>

                          <div className="mb-6">
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Save Current Look</p>
                            <div className="flex gap-2">
                              <input 
                                type="text"
                                value={presetName}
                                onChange={(e) => setPresetName(e.target.value)}
                                placeholder="e.g., Corporate Blue..."
                                className="flex-1 rounded-xl bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600 outline-none ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-600"
                              />
                              <button 
                                onClick={savePreset}
                                disabled={!presetName.trim()}
                                className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 disabled:opacity-50 disabled:shadow-none"
                              >
                                <Plus size={18} />
                              </button>
                            </div>
                          </div>

                          <div>
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Saved Presets</p>
                            <div className="max-h-60 space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                              {presets.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-8 text-center">
                                  <Bookmark size={24} className="mb-2 text-slate-200" />
                                  <p className="text-xs text-slate-400 italic">No presets saved yet.</p>
                                </div>
                              ) : (
                                presets.map((preset) => (
                                  <div 
                                    key={preset.id}
                                    className="group flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 transition-all hover:bg-white hover:border-indigo-200 hover:shadow-sm"
                                  >
                                    <button 
                                      onClick={() => {
                                        loadPreset(preset);
                                        setShowPresets(false);
                                      }}
                                      className="flex-1 text-left"
                                    >
                                      <p className="text-xs font-bold text-slate-700">{preset.name}</p>
                                      <p className="text-[10px] text-slate-500 line-clamp-1">{preset.blazerStyle} • {preset.lightingStyle}</p>
                                    </button>
                                    <button 
                                      onClick={() => deletePreset(preset.id)}
                                      className="ml-2 opacity-0 transition-opacity group-hover:opacity-100 text-slate-400 hover:text-red-500"
                                      title="Delete preset"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="group relative">
                    <button className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50">
                      <Sparkles size={16} />
                    </button>
                    <div className="absolute bottom-full right-0 mb-2 hidden w-64 rounded-xl bg-white p-3 shadow-xl ring-1 ring-slate-200 group-hover:block z-50">
                      <p className="mb-2 text-xs font-bold text-slate-900">Custom Instructions</p>
                      <textarea 
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                        onBlur={(e) => pushToHistory({ customPrompt: e.target.value })}
                        placeholder="e.g., add glasses..."
                        className="w-full rounded-lg bg-slate-50 p-2 text-xs font-medium text-slate-600 outline-none ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-600 min-h-[60px] resize-none"
                      />
                    </div>
                  </div>

                  <button 
                    onClick={() => setShowComparison(!showComparison)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                      showComparison 
                        ? 'bg-indigo-600 text-white shadow-sm' 
                        : 'bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Compare
                  </button>

                  <button 
                    onClick={generateHeadshot}
                    disabled={isGenerating}
                    className="flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
                  >
                    <RefreshCw size={16} className={isGenerating ? 'animate-spin' : ''} />
                    Regenerate
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="relative flex min-h-[400px] flex-col items-center justify-center overflow-hidden rounded-3xl bg-slate-900 shadow-2xl">
              <AnimatePresence mode="wait">
                {isGenerating ? (
                  <motion.div 
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex w-full flex-col items-center px-8 text-center"
                  >
                    <div className="relative mb-8">
                      <div className="h-24 w-24 animate-pulse rounded-full bg-indigo-500/20"></div>
                      <Sparkles className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 animate-bounce text-indigo-400" size={48} />
                    </div>
                    
                    <div className="mb-6 w-full max-w-xs overflow-hidden rounded-full bg-slate-800">
                      <motion.div 
                        className="h-2 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                        initial={{ width: 0 }}
                        animate={{ width: `${generationProgress}%` }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <p className="text-xl font-bold text-white">{generationStep}</p>
                      <p className="text-sm font-medium text-slate-400">{generationProgress}% Complete</p>
                    </div>

                    <div className="mt-8 flex flex-wrap justify-center gap-2">
                      {['Analyzing', 'Optimizing', 'Styling', 'Refining', 'Finalizing'].map((step, i) => (
                        <div 
                          key={step}
                          className={`h-1.5 w-8 rounded-full transition-all duration-500 ${
                            generationProgress >= (i + 1) * 20 ? 'bg-indigo-500' : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </motion.div>
                ) : generatedImage ? (
                  <motion.div 
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="h-full w-full p-4"
                  >
                    <div className={`grid h-full w-full gap-4 ${showComparison ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {showComparison && (
                        <div className="relative h-full w-full overflow-hidden rounded-2xl">
                          <img 
                            src={sourceImage || ''} 
                            alt="Original" 
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute bottom-2 left-2 rounded-md bg-black/50 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                            BEFORE
                          </div>
                        </div>
                      )}
                      <div className="relative h-full w-full overflow-hidden rounded-2xl">
                        <img 
                          src={generatedImage} 
                          alt="Generated Headshot" 
                          className="h-full w-full object-cover transition-all duration-300"
                          style={{ filter: getFilterCSS(selectedFilter) }}
                          referrerPolicy="no-referrer"
                        />
                        {showComparison && (
                          <div className="absolute bottom-2 left-2 rounded-md bg-indigo-600/80 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                            AFTER
                          </div>
                        )}
                      </div>
                    </div>

                    {generatedImages.length > 1 && (
                      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2 rounded-2xl bg-black/40 p-2 backdrop-blur-md">
                        {generatedImages.map((img, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSelectedImageIndex(idx)}
                            className={`h-12 w-12 overflow-hidden rounded-lg border-2 transition-all ${
                              selectedImageIndex === idx ? 'border-indigo-500 scale-110' : 'border-transparent opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img src={img} alt={`Variation ${idx + 1}`} className="h-full w-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div 
                    key="placeholder"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center p-8 text-center"
                  >
                    <div className="mb-6 flex items-center gap-4">
                      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-800 text-slate-600">
                        <Sparkles size={40} />
                      </div>
                      <div className="text-left">
                        <p className="text-lg font-medium text-slate-300">Ready to transform?</p>
                        <div className="relative mt-2">
                          <button 
                            onClick={() => setShowPresets(!showPresets)}
                            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                              showPresets ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                          >
                            <Bookmark size={14} />
                            Load Preset
                          </button>
                          
                          <AnimatePresence>
                            {showPresets && (
                              <motion.div 
                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                className="absolute left-0 top-full z-[60] mt-2 w-80 rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-slate-200"
                              >
                                <div className="mb-4 flex items-center justify-between">
                                  <div>
                                    <h3 className="text-sm font-bold text-slate-900">Style Presets</h3>
                                    <p className="text-[10px] text-slate-500">Save and reuse your favorite looks</p>
                                  </div>
                                  <button onClick={() => setShowPresets(false)} className="text-slate-400 hover:text-slate-600">
                                    <X size={18} />
                                  </button>
                                </div>

                                <div>
                                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Saved Presets</p>
                                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                                    {presets.length === 0 ? (
                                      <div className="flex flex-col items-center justify-center py-8 text-center">
                                        <Bookmark size={24} className="mb-2 text-slate-200" />
                                        <p className="text-xs text-slate-400 italic">No presets saved yet.</p>
                                      </div>
                                    ) : (
                                      presets.map((preset) => (
                                        <div 
                                          key={preset.id}
                                          className="group flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 transition-all hover:bg-white hover:border-indigo-200 hover:shadow-sm"
                                        >
                                          <button 
                                            onClick={() => {
                                              loadPreset(preset);
                                              setShowPresets(false);
                                            }}
                                            className="flex-1 text-left"
                                          >
                                            <p className="text-xs font-bold text-slate-700">{preset.name}</p>
                                            <p className="text-[10px] text-slate-500 line-clamp-1">{preset.blazerStyle} • {preset.lightingStyle}</p>
                                          </button>
                                          <button 
                                            onClick={() => deletePreset(preset.id)}
                                            className="ml-2 opacity-0 transition-opacity group-hover:opacity-100 text-slate-400 hover:text-red-500"
                                            title="Delete preset"
                                          >
                                            <Trash2 size={14} />
                                          </button>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                    <p className="max-w-xs text-sm text-slate-500 text-left">
                      Upload a photo and click generate to see the magic happen.
                    </p>
                    
                    <div className="mt-6 flex flex-col gap-4">
                      <div className="flex items-center gap-3">
                        <label className="relative inline-flex cursor-pointer items-center">
                          <input 
                            type="checkbox" 
                            className="peer sr-only" 
                            checked={transparentBackground}
                            onChange={(e) => {
                              const val = e.target.checked;
                              setTransparentBackground(val);
                              if (val) {
                                setBlurBackground(false);
                                pushToHistory({ transparentBackground: val, blurBackground: false });
                              } else {
                                pushToHistory({ transparentBackground: val });
                              }
                            }}
                          />
                          <div className="peer h-6 w-11 rounded-full bg-slate-700 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none"></div>
                          <span className="ml-3 text-sm font-medium text-slate-300">Transparent Background</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className={`relative inline-flex cursor-pointer items-center ${transparentBackground ? 'opacity-50 cursor-not-allowed' : ''}`}>
                          <input 
                            type="checkbox" 
                            className="peer sr-only" 
                            checked={blurBackground}
                            disabled={transparentBackground}
                            onChange={(e) => {
                              const val = e.target.checked;
                              setBlurBackground(val);
                              pushToHistory({ blurBackground: val });
                            }}
                          />
                          <div className="peer h-6 w-11 rounded-full bg-slate-700 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none"></div>
                          <span className="ml-3 text-sm font-medium text-slate-300">Blur Background</span>
                        </label>
                      </div>

                      <div className="mt-2">
                        <p className="mb-3 text-sm font-medium text-slate-400">Blazer Style</p>
                        <div className="flex flex-wrap gap-2">
                          {['modern fitted blazer', 'navy blue blazer', 'charcoal grey blazer'].map((style) => (
                            <button
                              key={style}
                              onClick={() => {
                                setBlazerStyle(style);
                                pushToHistory({ blazerStyle: style });
                              }}
                              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                                blazerStyle === style 
                                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' 
                                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                              }`}
                            >
                              {style.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4">
                        <p className="mb-2 text-sm font-medium text-slate-400">Lighting Style</p>
                        <select 
                          value={lightingStyle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLightingStyle(val);
                            pushToHistory({ lightingStyle: val });
                          }}
                          className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 outline-none ring-1 ring-slate-700 transition-all focus:ring-2 focus:ring-indigo-600"
                        >
                          <option value="studio lighting">Studio Lighting</option>
                          <option value="natural outdoor light">Natural Outdoor Light</option>
                          <option value="dramatic effect lighting">Dramatic Effect Lighting</option>
                        </select>
                      </div>

                      <div className="mt-4">
                        <p className="mb-2 text-sm font-medium text-slate-400">Background Style</p>
                        <select 
                          value={backgroundStyle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBackgroundStyle(val);
                            pushToHistory({ backgroundStyle: val });
                          }}
                          disabled={transparentBackground}
                          className={`w-full rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 outline-none ring-1 ring-slate-700 transition-all focus:ring-2 focus:ring-indigo-600 ${transparentBackground ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <option value="studio">Clean Studio</option>
                          <option value="gradient">Soft Gradient</option>
                          <option value="pattern">Geometric Pattern</option>
                          <option value="abstract art">Abstract Art</option>
                        </select>
                      </div>

                      <div className="mt-4">
                        <p className="mb-2 text-sm font-medium text-slate-400">AI Model</p>
                        <select 
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 outline-none ring-1 ring-slate-700 transition-all focus:ring-2 focus:ring-indigo-600"
                        >
                          <option value="gemini-2.5-flash-image">Gemini 2.5 Flash (Standard)</option>
                          <option value="gemini-3.1-flash-image-preview">Gemini 3.1 Flash (High Quality)</option>
                          <option value="gemini-3-pro-image-preview">Gemini 3 Pro (Best Quality)</option>
                        </select>
                        {(selectedModel === 'gemini-3-pro-image-preview' || selectedModel === 'gemini-3.1-flash-image-preview') && (
                          <p className="mt-1 text-[10px] text-indigo-400">Requires personal API key selection</p>
                        )}
                      </div>

                      <div className="mt-4">
                        <p className="mb-2 text-sm font-medium text-slate-400">Custom Instructions (Optional)</p>
                        <textarea 
                          value={customPrompt}
                          onChange={(e) => setCustomPrompt(e.target.value)}
                          onBlur={(e) => pushToHistory({ customPrompt: e.target.value })}
                          placeholder="e.g., add glasses, change hair color, etc."
                          className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 outline-none ring-1 ring-slate-700 transition-all focus:ring-2 focus:ring-indigo-600 min-h-[80px] resize-none"
                        />
                      </div>
                    </div>

                    <button 
                      onClick={generateHeadshot}
                      disabled={!sourceImage || isGenerating}
                      className="mt-8 flex items-center gap-2 rounded-full bg-indigo-600 px-8 py-3 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 hover:shadow-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50 active:scale-95"
                    >
                      <Sparkles size={18} />
                      Generate Headshot
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {error && (
                <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-red-500/10 p-4 text-left text-sm font-medium text-red-400 backdrop-blur-sm border border-red-500/20">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-full bg-red-500/20 p-1">
                      <X size={14} />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-red-300">Generation Issue</p>
                      <p className="mt-1 text-xs opacity-90">{error}</p>
                      <div className="mt-3 rounded-lg bg-red-500/10 p-2 text-[10px] text-red-200/80">
                        <p className="font-bold uppercase tracking-wider">Quick Tips:</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          <li>Ensure your face is clearly visible and well-lit.</li>
                          <li>Avoid blurry or low-resolution source images.</li>
                          <li>Make sure there's only one person in the photo.</li>
                          <li>Try a different AI model if the issue persists.</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {generatedImage && !isGenerating && (
              <div className="mt-6 space-y-6">
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Apply Filter</p>
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                    {[
                      { id: 'none', name: 'Original' },
                      { id: 'vintage', name: 'Vintage' },
                      { id: 'bw', name: 'B&W' },
                      { id: 'sepia', name: 'Sepia' },
                      { id: 'vivid', name: 'Vivid' }
                    ].map((filter) => (
                      <button
                        key={filter.id}
                        onClick={() => setSelectedFilter(filter.id)}
                        className={`flex min-w-[80px] flex-col items-center gap-2 rounded-xl p-2 transition-all ${
                          selectedFilter === filter.id 
                            ? 'bg-indigo-50 ring-2 ring-indigo-600' 
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div 
                          className="h-12 w-12 overflow-hidden rounded-lg bg-slate-200 shadow-inner"
                          style={{ filter: getFilterCSS(filter.id) }}
                        >
                          <img 
                            src={generatedImage} 
                            alt={filter.name} 
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <span className={`text-[10px] font-bold ${selectedFilter === filter.id ? 'text-indigo-600' : 'text-slate-500'}`}>
                          {filter.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="relative flex-1">
                    <button 
                      onClick={() => setShowDownloadOptions(!showDownloadOptions)}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-4 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 active:scale-95"
                    >
                      <Download size={20} />
                      Download Options
                    </button>

                    <AnimatePresence>
                      {showDownloadOptions && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute bottom-full left-0 mb-4 w-72 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-slate-200 z-[60]"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">Download Settings</h3>
                            <button onClick={() => setShowDownloadOptions(false)} className="text-slate-400 hover:text-slate-600">
                              <X size={16} />
                            </button>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">File Format</p>
                              <div className="grid grid-cols-2 gap-2">
                                <button 
                                  onClick={() => downloadImage('png', 1)}
                                  className="rounded-xl border border-slate-200 p-2 text-center text-xs font-bold text-slate-600 transition-all hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  PNG (Lossless)
                                </button>
                                <button 
                                  onClick={() => downloadImage('jpeg', 1)}
                                  className="rounded-xl border border-slate-200 p-2 text-center text-xs font-bold text-slate-600 transition-all hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  JPG (Compact)
                                </button>
                              </div>
                            </div>

                            <div>
                              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Image Size</p>
                              <div className="space-y-2">
                                <button 
                                  onClick={() => downloadImage('png', 0.5)}
                                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition-all hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  <div>
                                    <p className="text-xs font-bold text-slate-700">Small (50%)</p>
                                    <p className="text-[10px] text-slate-500">Best for web avatars</p>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400" />
                                </button>
                                <button 
                                  onClick={() => downloadImage('png', 1)}
                                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition-all hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  <div>
                                    <p className="text-xs font-bold text-slate-700">Original (100%)</p>
                                    <p className="text-[10px] text-slate-500">Standard high resolution</p>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400" />
                                </button>
                                <button 
                                  onClick={() => downloadImage('png', 2)}
                                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition-all hover:bg-slate-50 hover:border-indigo-300"
                                >
                                  <div>
                                    <p className="text-xs font-bold text-slate-700">Ultra (200%)</p>
                                    <p className="text-[10px] text-slate-500">Best for large prints</p>
                                  </div>
                                  <ChevronRight size={14} className="text-slate-400" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="relative">
                    <button 
                      onClick={handleShare}
                      className="flex items-center justify-center rounded-2xl bg-white px-6 py-4 font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-slate-50 active:scale-95"
                    >
                      <Share size={20} />
                      Share
                    </button>

                    <AnimatePresence>
                      {showShareMenu && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute bottom-full right-0 mb-4 w-64 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-slate-200 z-[60]"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">Share Headshot</h3>
                            <button onClick={() => setShowShareMenu(false)} className="text-slate-400 hover:text-slate-600">
                              <X size={16} />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <a 
                              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex flex-col items-center gap-2 rounded-xl bg-slate-50 p-3 transition-all hover:bg-blue-50 hover:text-blue-600"
                            >
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white">
                                <Briefcase size={20} />
                              </div>
                              <span className="text-[10px] font-bold">LinkedIn</span>
                            </a>
                            <a 
                              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent('Check out my new AI headshot!')}&url=${encodeURIComponent(window.location.href)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex flex-col items-center gap-2 rounded-xl bg-slate-50 p-3 transition-all hover:bg-sky-50 hover:text-sky-500"
                            >
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500 text-white">
                                <Sparkles size={20} />
                              </div>
                              <span className="text-[10px] font-bold">Twitter</span>
                            </a>
                          </div>

                          <div className="mt-4 border-t border-slate-100 pt-4">
                            <button 
                              onClick={copyToClipboard}
                              className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition-all hover:bg-slate-100"
                            >
                              <span className="truncate">{copySuccess ? 'Copied!' : 'Copy Link'}</span>
                              <Check size={16} className={copySuccess ? 'text-green-500' : 'text-slate-400'} />
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Rate this Headshot</h3>
                    {isFeedbackSubmitted && (
                      <motion.span 
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="text-xs font-bold text-green-500"
                      >
                        Thank you for your feedback!
                      </motion.span>
                    )}
                  </div>
                  
                  <div className="mb-6 flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        onClick={() => setRating(star)}
                        onMouseEnter={() => !isFeedbackSubmitted && setRating(star)}
                        className={`transition-all ${isFeedbackSubmitted ? 'cursor-default' : 'hover:scale-110 active:scale-95'}`}
                        disabled={isFeedbackSubmitted}
                      >
                        <Star 
                          size={28} 
                          fill={rating >= star ? "#fbbf24" : "transparent"} 
                          className={rating >= star ? "text-amber-400" : "text-slate-200"} 
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-bold text-slate-400">
                      {rating === 5 ? 'Excellent!' : rating === 4 ? 'Great' : rating === 3 ? 'Good' : rating === 2 ? 'Fair' : rating === 1 ? 'Poor' : 'Select rating'}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <textarea 
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder="Any specific comments on the quality? (optional)"
                      disabled={isFeedbackSubmitted}
                      className="w-full rounded-xl bg-slate-50 p-4 text-sm font-medium text-slate-600 outline-none ring-1 ring-slate-200 transition-all focus:ring-2 focus:ring-indigo-600 min-h-[100px] resize-none disabled:opacity-50"
                    />
                    <button 
                      onClick={submitFeedback}
                      disabled={rating === 0 || isFeedbackSubmitted}
                      className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-lg transition-all hover:bg-slate-800 disabled:opacity-50 active:scale-95"
                    >
                      {isFeedbackSubmitted ? 'Feedback Received' : 'Submit Feedback'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Features Section */}
        <section className="mt-32 grid gap-8 md:grid-cols-3">
          <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles size={24} />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">AI-Powered Realism</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Our advanced models analyze your facial structure to maintain your true identity while enhancing lighting and background.
            </p>
          </div>
          <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Briefcase size={24} />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">Professional Styles</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Choose from various corporate styles, from creative studio looks to formal boardroom appearances.
            </p>
          </div>
          <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <ShieldCheck size={24} />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">Privacy First</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Your photos are processed securely and never stored. You maintain full ownership of all generated content.
            </p>
          </div>
        </section>
      </main>

      <footer className="mt-32 border-t border-slate-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <div className="flex items-center justify-center gap-2 opacity-50 grayscale transition-all hover:opacity-100 hover:grayscale-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Camera size={16} />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">HeadshotAI</span>
          </div>
          <p className="mt-4 text-sm text-slate-500">© 2026 HeadshotAI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
