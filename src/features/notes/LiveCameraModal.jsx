import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, RefreshCw, Camera, AlertCircle } from 'lucide-react';

export default function LiveCameraModal({ isOpen, onClose, onCapture, onFallbackFile }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facingMode, setFacingMode] = useState('environment');
  const [errorMsg, setErrorMsg] = useState('');
  const [isReady, setIsReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async (mode) => {
    stopStream();
    setErrorMsg('');
    setIsReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Live camera API is unavailable in this browser. Tap below to use device camera.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        setIsReady(true);
      }
    } catch (err) {
      // Retry without exact facingMode if rear camera constraint fails on laptop
      if (mode === 'environment') {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          streamRef.current = fallbackStream;
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            await videoRef.current.play().catch(() => {});
            setIsReady(true);
            return;
          }
        } catch {}
      }
      setErrorMsg(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow "While using the app" or "Only this time" in browser permissions.'
          : (err.message || 'Could not start camera.')
      );
    }
  }, [stopStream]);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }
    startCamera(facingMode);
    return () => stopStream();
  }, [isOpen, facingMode, startCamera, stopStream]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const maxSide = 1400;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxSide || h > maxSide) {
      const ratio = Math.min(maxSide / w, maxSide / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

    stopStream();
    onCapture({
      type: 'camera',
      mediaBase64: dataUrl,
      mediaMime: 'image/jpeg',
      mediaName: `camera_${Date.now()}.jpg`,
      text: ''
    });
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 360,
        backgroundColor: '#000000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between'
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 18px',
          background: 'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, transparent 100%)',
          zIndex: 2
        }}
      >
        <button
          type="button"
          onClick={() => { stopStream(); onClose(); }}
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(255,255,255,0.12)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
          aria-label="Close camera"
        >
          <X size={20} />
        </button>

        <span style={{ color: '#ffffff', fontSize: '13px', fontWeight: 800, letterSpacing: '0.4px' }}>
          📷 Live Camera
        </span>

        <button
          type="button"
          onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(255,255,255,0.12)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
          title="Flip Camera"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Live Video Preview */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
        {errorMsg ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#fca5a5', maxWidth: '340px' }}>
            <AlertCircle size={40} style={{ margin: '0 auto 12px auto', color: '#f87171' }} />
            <p style={{ fontSize: '13.5px', fontWeight: 700, lineHeight: 1.5, margin: '0 0 16px 0' }}>{errorMsg}</p>
            {onFallbackFile && (
              <button
                type="button"
                onClick={() => { stopStream(); onClose(); onFallbackFile(); }}
                style={{
                  padding: '10px 18px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#38bdf8',
                  color: '#082f49',
                  fontSize: '13px',
                  fontWeight: 900,
                  cursor: 'pointer'
                }}
              >
                Use Native Camera / Picker
              </button>
            )}
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover'
            }}
          />
        )}
      </div>

      {/* Bottom Shutter Button */}
      <div
        style={{
          padding: '22px 20px 32px 20px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          background: 'linear-gradient(0deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
          zIndex: 2
        }}
      >
        <button
          type="button"
          disabled={!isReady}
          onClick={handleSnap}
          style={{
            width: '74px',
            height: '74px',
            borderRadius: '50%',
            border: '4px solid #ffffff',
            background: isReady ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: isReady ? 'pointer' : 'not-allowed',
            padding: '5px'
          }}
          aria-label="Capture Photo"
        >
          <span
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              background: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#0b0f19'
            }}
          >
            <Camera size={24} />
          </span>
        </button>
        <span style={{ color: '#cbd5e1', fontSize: '11.5px', fontWeight: 700 }}>
          {isReady ? 'Tap to capture & set schedule' : 'Starting camera...'}
        </span>
      </div>
    </div>
  );
}
