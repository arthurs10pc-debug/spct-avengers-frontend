import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Upload, Download, Image as ImageIcon, Sparkles, RefreshCw, Check } from 'lucide-react';

function sanitizeFileName(raw) {
  return String(raw || '')
    .trim()
    .replace(/\.(jpe?g|png|webp|avif|gif|bmp|svg)$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
}

export function extractDroppedImageUrl(dataTransfer) {
  if (!dataTransfer) return null;
  const html = dataTransfer.getData('text/html');
  if (html) {
    const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match && match[1]) {
      return match[1].replace(/&amp;/g, '&');
    }
  }
  const uriList = dataTransfer.getData('text/uri-list');
  if (uriList) {
    const first = uriList.split('\n').map(s => s.trim()).find(s => s && !s.startsWith('#'));
    if (first && (first.startsWith('http://') || first.startsWith('https://') || first.startsWith('data:image/'))) {
      return first;
    }
  }
  const plain = dataTransfer.getData('text/plain');
  if (plain) {
    const trimmed = plain.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:image/')) {
      return trimmed;
    }
  }
  return null;
}

export default function JpgRenamerModal({ isOpen, onClose, backendUrl, initialPayload, onClearInitial }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [imgDimensions, setImgDimensions] = useState(null);
  const [originalLabel, setOriginalLabel] = useState('');
  const [customName, setCustomName] = useState('');
  const [quality, setQuality] = useState(0.95);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null); // { type: 'success' | 'error', text }
  const [urlInput, setUrlInput] = useState('');

  const fileInputRef = useRef(null);
  const nameInputRef = useRef(null);

  const loadDataUrlIntoPreview = useCallback((dataUrl, origLabel = '') => {
    const img = new window.Image();
    img.onload = () => {
      setPreviewUrl(dataUrl);
      setImgDimensions({ w: img.naturalWidth, h: img.naturalHeight });
      setOriginalLabel(origLabel);
      setCustomName(''); // Always start blank so user types exact custom name cleanly
      setStatusMsg(null);
      setIsLoading(false);
      setTimeout(() => nameInputRef.current?.focus(), 60);
    };
    img.onerror = () => {
      setIsLoading(false);
      setStatusMsg({ type: 'error', text: 'Could not decode image. Try another image or file.' });
    };
    img.src = dataUrl;
  }, []);

  const loadFromFile = useCallback((file) => {
    if (!file) return;
    setIsLoading(true);
    setStatusMsg(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        loadDataUrlIntoPreview(ev.target.result, file.name || 'image');
      }
    };
    reader.onerror = () => {
      setIsLoading(false);
      setStatusMsg({ type: 'error', text: 'Could not read dropped file.' });
    };
    reader.readAsDataURL(file);
  }, [loadDataUrlIntoPreview]);

  const loadFromUrl = useCallback(async (rawUrl) => {
    const cleanUrl = String(rawUrl || '').trim();
    if (!cleanUrl) return;
    setIsLoading(true);
    setStatusMsg(null);

    if (cleanUrl.startsWith('data:image/')) {
      loadDataUrlIntoPreview(cleanUrl, 'Google / Clipboard Image');
      return;
    }

    try {
      const res = await fetch(`${backendUrl}/api/tools/fetch-image?url=${encodeURIComponent(cleanUrl)}`);
      const data = await res.json();
      if (res.ok && data.success && data.dataUrl) {
        loadDataUrlIntoPreview(data.dataUrl, cleanUrl.split('/').pop()?.split('?')[0] || 'Online Image');
        return;
      }
      throw new Error(data.error || 'Could not fetch online image');
    } catch (err) {
      setIsLoading(false);
      setStatusMsg({ type: 'error', text: err.message || 'Could not load image from URL.' });
    }
  }, [backendUrl, loadDataUrlIntoPreview]);

  // Handle initial file/URL if dropped directly onto the dashboard card
  useEffect(() => {
    if (!isOpen || !initialPayload) return;
    if (initialPayload.file) {
      loadFromFile(initialPayload.file);
    } else if (initialPayload.url) {
      loadFromUrl(initialPayload.url);
    }
    if (onClearInitial) onClearInitial();
  }, [isOpen, initialPayload, loadFromFile, loadFromUrl, onClearInitial]);

  // Support Ctrl+V / Cmd+V paste anywhere while open
  useEffect(() => {
    if (!isOpen) return;
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            e.preventDefault();
            loadFromFile(f);
            return;
          }
        }
      }
      const txt = e.clipboardData?.getData('text/plain');
      if (txt && (txt.startsWith('http://') || txt.startsWith('https://') || txt.startsWith('data:image/'))) {
        if (document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
          loadFromUrl(txt);
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, loadFromFile, loadFromUrl]);

  if (!isOpen) return null;

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      loadFromFile(e.dataTransfer.files[0]);
      return;
    }

    const draggedUrl = extractDroppedImageUrl(e.dataTransfer);
    if (draggedUrl) {
      loadFromUrl(draggedUrl);
      return;
    }

    setStatusMsg({ type: 'error', text: 'Drop an image file or drag a photo directly from Google Images.' });
  };

  const handleDownloadJpg = (e) => {
    if (e) e.preventDefault();
    if (!previewUrl) return;

    const finalBase = sanitizeFileName(customName) || `image_${Date.now()}`;
    const finalFileName = `${finalBase}.jpg`;

    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1000;
      canvas.height = img.naturalHeight || 1000;
      const ctx = canvas.getContext('2d');
      // Crisp white background so transparent PNG/WEBP never turns black in JPG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = finalFileName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (document.body.contains(a)) document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 1200);
        setStatusMsg({
          type: 'success',
          text: `✓ Downloaded "${finalFileName}" (${(blob.size / 1024).toFixed(1)} KB) in JPG format!`
        });
      }, 'image/jpeg', quality);
    };
    img.src = previewUrl;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 7, 12, 0.84)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        zIndex: 310,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-card tools-modal-scroll"
        style={{
          background: 'linear-gradient(155deg, rgba(18, 24, 38, 0.98) 0%, rgba(8, 12, 20, 0.99) 100%)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '640px',
          maxHeight: '94dvh',
          overflowY: 'auto',
          padding: '20px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0,0,0,0.82)'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.28) 0%, rgba(217, 119, 6, 0.16) 100%)', border: '1px solid rgba(245, 158, 11, 0.45)', color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ImageIcon size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#ffffff' }}>
                Instant JPG Renamer &amp; Converter
              </h3>
              <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}>
                Drag from Google / PC • Type Any Name • Instant .JPG Download
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.08)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* TOP SINGLE-LINE CUSTOM FILENAME BAR (Always visible as soon as image is dropped/loaded) */}
        {previewUrl && (
          <form onSubmit={handleDownloadJpg} style={{ marginBottom: '14px', background: 'rgba(245, 158, 11, 0.1)', border: '1.5px solid rgba(245, 158, 11, 0.45)', borderRadius: '14px', padding: '12px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 900, color: '#fbbf24', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              ✍️ Write Custom File Name (Saves as .JPG)
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '10px', padding: '0 10px' }}>
                <input
                  ref={nameInputRef}
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Type name here (e.g. vesu dental clinic)..."
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 700,
                    padding: '10px 4px'
                  }}
                />
                <span style={{ color: '#fbbf24', fontSize: '12.5px', fontWeight: 900 }}>.jpg</span>
              </div>

              <button
                type="submit"
                className="touch-btn"
                style={{
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  color: '#0b0f19',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 18px',
                  fontSize: '13px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Download size={15} />
                <span>Download .JPG</span>
              </button>
            </div>
          </form>
        )}

        {/* Status Toast */}
        {statusMsg && (
          <div
            style={{
              marginBottom: '12px',
              padding: '10px 12px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 800,
              background: statusMsg.type === 'success' ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.16)',
              border: `1px solid ${statusMsg.type === 'success' ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
              color: statusMsg.type === 'success' ? '#4ade80' : '#fca5a5'
            }}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Dropzone OR Image Preview */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) loadFromFile(f);
          }}
        />

        {!previewUrl ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: `2px dashed ${isDragging ? '#fbbf24' : 'rgba(255,255,255,0.22)'}`,
              background: isDragging ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255,255,255,0.03)',
              borderRadius: '18px',
              padding: '44px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease, background 0.15s ease'
            }}
          >
            {isLoading ? (
              <div style={{ color: '#fbbf24', fontWeight: 800, fontSize: '14px' }}>Loading &amp; preparing image...</div>
            ) : (
              <>
                <Upload size={36} style={{ color: '#fbbf24', margin: '0 auto 12px auto' }} />
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#ffffff' }}>
                  Drag &amp; Drop Any Photo Here (From Google or PC)
                </div>
                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '6px', fontWeight: 600 }}>
                  Supports WebP, PNG, AVIF, JPG, SVG, or Ctrl+V paste • Always exports clean <strong>.JPG</strong>
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            style={{
              background: '#05070c',
              border: `1.5px solid ${isDragging ? '#fbbf24' : 'rgba(255,255,255,0.14)'}`,
              borderRadius: '16px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              alignItems: 'center'
            }}
          >
            <img src={previewUrl} alt="Preview" style={{ maxHeight: '260px', maxWidth: '100%', objectFit: 'contain', borderRadius: '10px' }} />
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '11px', color: '#94a3b8' }}>
              <span>
                {imgDimensions ? `${imgDimensions.w} × ${imgDimensions.h}px` : ''} {originalLabel ? `• Original: ${originalLabel.slice(0, 32)}` : ''}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <select
                  value={quality}
                  onChange={(e) => setQuality(parseFloat(e.target.value))}
                  style={{ background: 'rgba(255,255,255,0.08)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.16)', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 700 }}
                >
                  <option value={0.95}>JPG Quality: High (95%)</option>
                  <option value={0.85}>JPG Quality: Balanced (85%)</option>
                </select>
                <button
                  type="button"
                  onClick={() => { setPreviewUrl(''); setCustomName(''); setStatusMsg(null); }}
                  style={{ background: 'rgba(255,255,255,0.08)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.16)', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCw size={11} />
                  <span>New Photo</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Optional Paste URL bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (urlInput.trim()) loadFromUrl(urlInput);
          }}
          style={{ display: 'flex', gap: '8px', marginTop: '12px' }}
        >
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Or paste Google/online image link here..."
            style={{
              flex: 1,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: '10px',
              padding: '8px 12px',
              color: '#ffffff',
              fontSize: '12px',
              outline: 'none'
            }}
          />
          <button
            type="submit"
            style={{
              background: 'rgba(255,255,255,0.1)',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.18)',
              borderRadius: '10px',
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            Load URL
          </button>
        </form>
      </div>
    </div>
  );
}
