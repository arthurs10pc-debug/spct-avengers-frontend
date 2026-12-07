import React, { useState, useEffect, useCallback } from 'react';
import {
  X, FileText, List, Clock, Calendar, Send, Plus, CheckSquare, Square,
  CheckCircle2, Trash2, RefreshCw, ShieldCheck, Repeat, UserCheck, Settings
} from 'lucide-react';

function formatScheduleTime(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return String(dateStr);
  }
}

function getDefaultManualDateTime() {
  const d = new Date(Date.now() + 5 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TelegramQuickModal({
  mode, // 'schedule' | 'list' | 'setup' | null
  onClose,
  onSwitchMode,
  draftPayload, // { type: 'camera' | 'upload' | 'text', mediaBase64, mediaMime, mediaName, text }
  backendUrl,
  userProfile,
  notesList,
  onSaveToNotes,
  onOpenFullNotes
}) {
  const [captionText, setCaptionText] = useState('');
  const [scheduleType, setScheduleType] = useState('manual'); // 'every_min' | 'every_hour' | 'every_day' | 'manual'
  const [sendMode, setSendMode] = useState('once'); // 'once' | 'repeat'
  const [manualDateTime, setManualDateTime] = useState(getDefaultManualDateTime);
  const [senderNameInput, setSenderNameInput] = useState('');
  const [chatIdInput, setChatIdInput] = useState('1418347247');
  const [customBotTokenInput, setCustomBotTokenInput] = useState('');
  const [alsoSaveNote, setAlsoSaveNote] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [tgConfig, setTgConfig] = useState({
    connected: false,
    botName: '',
    botUsername: '',
    chatId: '1418347247',
    senderName: '',
    usingCustomToken: false
  });
  const [schedules, setSchedules] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listSubTab, setListSubTab] = useState('telegram'); // 'telegram' | 'notes'
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'pending' | 'sent'

  // Google Keep Style Checklist State (when 4th circle "List" is tapped)
  const [checklistTitle, setChecklistTitle] = useState('');
  const [checklistItems, setChecklistItems] = useState([{ id: 1, text: '', done: false }]);
  const [newChecklistInput, setNewChecklistInput] = useState('');

  useEffect(() => {
    if (draftPayload) {
      setCaptionText(draftPayload.text || '');
      setScheduleType('manual');
      setSendMode('once');
      setManualDateTime(getDefaultManualDateTime());
      setFeedback(null);
      if (draftPayload.type === 'checklist') {
        setChecklistTitle('');
        setChecklistItems([]);
        setNewChecklistInput('');
      }
    }
  }, [draftPayload]);

  const fetchTgConfig = useCallback(async () => {
    try {
      const email = userProfile?.email || 'sataparahetkumar@gmail.com';
      const res = await fetch(`${backendUrl}/api/telegram/config?email=${encodeURIComponent(email)}`);
      const data = await res.json();
      if (data && data.success) {
        setTgConfig(data);
        setSenderNameInput(data.senderName || data.botName || '');
        setChatIdInput(data.chatId || '1418347247');
      }
    } catch {}
  }, [backendUrl, userProfile?.email]);

  const fetchSchedules = useCallback(async () => {
    setLoadingList(true);
    try {
      const email = userProfile?.email || 'sataparahetkumar@gmail.com';
      const res = await fetch(`${backendUrl}/api/telegram/schedules?email=${encodeURIComponent(email)}`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.items)) {
        setSchedules(data.items);
      }
    } catch {}
    setLoadingList(false);
  }, [backendUrl, userProfile?.email]);

  useEffect(() => {
    if (!mode) return;
    fetchTgConfig();
    if (mode === 'list') {
      fetchSchedules();
    }
  }, [mode, fetchTgConfig, fetchSchedules]);

  if (!mode) return null;

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const email = userProfile?.email || 'sataparahetkumar@gmail.com';
      const payload = {
        email,
        chatId: chatIdInput.trim() || '1418347247',
        senderName: senderNameInput.trim()
      };
      if (customBotTokenInput.trim()) {
        payload.customBotToken = customBotTokenInput.trim();
      }
      const res = await fetch(`${backendUrl}/api/telegram/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save Telegram settings');
      setTgConfig(data);
      setCustomBotTokenInput('');
      setFeedback({
        type: 'success',
        msg: `✅ Saved! Personal messages will arrive from "${data.senderName || data.botName || 'Telegram'}" (Chat ID: ${data.chatId}).`
      });
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddChecklistItem = () => {
    const val = newChecklistInput.trim();
    if (!val) return;
    setChecklistItems((prev) => [...prev, { id: Date.now() + Math.random(), text: val, done: false }]);
    setNewChecklistInput('');
  };

  const buildEffectiveText = () => {
    if (draftPayload?.type === 'checklist') {
      const pendingNew = newChecklistInput.trim();
      const allItems = pendingNew
        ? [...checklistItems, { id: Date.now(), text: pendingNew, done: false }]
        : checklistItems;
      const lines = allItems
        .filter((it) => it.text && it.text.trim())
        .map((it) => `${it.done ? '☑' : '☐'} ${it.text.trim()}`);
      const head = checklistTitle.trim() ? `📋 ${checklistTitle.trim()}\n` : '';
      return `${head}${lines.join('\n')}`.trim();
    }
    return (captionText || '').trim();
  };

  const handleScheduleSubmit = async (sendImmediately = false) => {
    const trimmedText = buildEffectiveText();
    const hasMedia = Boolean(draftPayload?.mediaBase64);

    if (!trimmedText && !hasMedia) {
      setFeedback({ type: 'error', msg: draftPayload?.type === 'checklist' ? 'Please add at least one checklist item.' : 'Please write text or capture/upload an image or video.' });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const email = userProfile?.email || 'sataparahetkumar@gmail.com';
      const res = await fetch(`${backendUrl}/api/telegram/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          type: draftPayload?.type || 'text',
          text: trimmedText,
          mediaBase64: draftPayload?.mediaBase64 || '',
          mediaMime: draftPayload?.mediaMime || '',
          mediaName: draftPayload?.mediaName || '',
          targetChatId: chatIdInput.trim() || tgConfig.chatId || '1418347247',
          senderName: senderNameInput.trim() || tgConfig.senderName || '',
          scheduleType,
          sendMode: scheduleType === 'manual' ? 'once' : sendMode,
          manualRunAt: scheduleType === 'manual' ? new Date(manualDateTime).toISOString() : null,
          sendImmediately
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to schedule Telegram message');
      }

      if (alsoSaveNote && onSaveToNotes) {
        onSaveToNotes({
          title: trimmedText ? trimmedText.slice(0, 42) : (draftPayload?.type === 'camera' ? '📷 Camera Snap' : '🖼️ Media Note'),
          content: trimmedText || (draftPayload?.mediaName || 'Scheduled Telegram media'),
          mediaBase64: draftPayload?.mediaBase64 || '',
          mediaMime: draftPayload?.mediaMime || '',
          mediaName: draftPayload?.mediaName || ''
        });
      }

      setFeedback({
        type: 'success',
        msg: sendImmediately
          ? '✅ Sent to your Telegram personal chat right now!'
          : `✅ Scheduled! Your personal Telegram message will arrive at ${formatScheduleTime(data.item?.nextRunAt)}.`
      });

      setTimeout(() => {
        fetchSchedules();
        onSwitchMode('list');
      }, 900);
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendNowItem = async (id) => {
    try {
      const res = await fetch(`${backendUrl}/api/telegram/schedule/${id}/send-now`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to send');
      setFeedback({ type: 'success', msg: '✅ Personal message delivered to Telegram!' });
      fetchSchedules();
    } catch (e) {
      setFeedback({ type: 'error', msg: e.message });
    }
  };

  const handleMarkDoneItem = async (id) => {
    try {
      const res = await fetch(`${backendUrl}/api/telegram/schedule/${id}/done`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to mark Done');
      setFeedback({ type: 'success', msg: '✅ Marked as Done & stopped!' });
      fetchSchedules();
    } catch (e) {
      setFeedback({ type: 'error', msg: e.message });
    }
  };

  const handleDeleteItem = async (id) => {
    try {
      await fetch(`${backendUrl}/api/telegram/schedule/${id}`, { method: 'DELETE' });
      setSchedules((prev) => prev.filter((item) => item._id !== id));
    } catch {}
  };

  const scheduleLabels = {
    every_min: 'Every Min',
    every_hour: 'Every Hour',
    every_day: 'Every Day',
    manual: 'Manual Time'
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
        backgroundColor: '#000000',
        zIndex: 320,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-card tools-modal-scroll"
        style={{
          background: '#080b11',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          borderRadius: '22px',
          width: '100%',
          maxWidth: '540px',
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '20px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0,0,0,0.78)',
          position: 'relative'
        }}
      >
        {/* Top Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff'
              }}
            >
              {mode === 'setup' ? <Settings size={18} /> : mode === 'list' ? <List size={18} /> : <Clock size={18} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#ffffff' }}>
                {mode === 'setup'
                  ? 'Telegram Sender Name & Settings'
                  : mode === 'list'
                    ? 'Keep Notes & Telegram Queue'
                    : 'Schedule Telegram Personal Message'}
              </h3>
              <span style={{ fontSize: '11px', color: tgConfig.connected ? '#38bdf8' : '#fbbf24', fontWeight: 700 }}>
                {tgConfig.connected
                  ? `✈️ Connected: ${tgConfig.botName || 'Telegram'} (@${tgConfig.botUsername})`
                  : '✈️ Telegram Personal DM Ready'}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {mode !== 'list' && (
              <button
                type="button"
                onClick={() => onSwitchMode('list')}
                style={{
                  background: 'rgba(167, 139, 250, 0.16)',
                  border: '1px solid rgba(167, 139, 250, 0.4)',
                  color: '#c4b5fd',
                  borderRadius: '10px',
                  padding: '6px 10px',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Clock size={12} />
                <span>History</span>
              </button>
            )}
            {mode !== 'setup' && (
              <button
                type="button"
                onClick={() => onSwitchMode('setup')}
                style={{
                  background: 'rgba(56, 189, 248, 0.16)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  color: '#38bdf8',
                  borderRadius: '10px',
                  padding: '6px 10px',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <UserCheck size={13} />
                <span>Sender Name</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.18)',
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
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            style={{
              marginBottom: '12px',
              padding: '10px 12px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 700,
              backgroundColor: feedback.type === 'success' ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.16)',
              border: `1px solid ${feedback.type === 'success' ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
              color: feedback.type === 'success' ? '#4ade80' : '#fca5a5'
            }}
          >
            {feedback.msg}
          </div>
        )}

        {/* ===================================================
            MODE 1: SCHEDULE PHOTO / VIDEO / TEXT -> TELEGRAM DM
           =================================================== */}
        {mode === 'schedule' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {draftPayload?.mediaBase64 && (
              <div style={{ borderRadius: '14px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.14)', background: '#070a12', maxHeight: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {draftPayload.mediaMime?.startsWith('video/') ? (
                  <video src={draftPayload.mediaBase64} controls style={{ maxHeight: '215px', maxWidth: '100%' }} />
                ) : (
                  <img src={draftPayload.mediaBase64} alt="Captured preview" style={{ maxHeight: '215px', maxWidth: '100%', objectFit: 'contain' }} />
                )}
              </div>
            )}

            {draftPayload?.type === 'checklist' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: '14px', padding: '12px' }}>
                <input
                  type="text"
                  value={checklistTitle}
                  onChange={(e) => setChecklistTitle(e.target.value)}
                  placeholder="Title (e.g. Shopping List, Today Tasks...)"
                  style={{
                    width: '100%',
                    background: 'transparent',
                    border: 'none',
                    borderBottom: '1px solid rgba(255,255,255,0.14)',
                    padding: '4px 2px 8px 2px',
                    color: '#ffffff',
                    fontSize: '15px',
                    fontWeight: 800,
                    outline: 'none'
                  }}
                />

                {checklistItems.map((it) => (
                  <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 2px' }}>
                    <button
                      type="button"
                      onClick={() => setChecklistItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
                      style={{ background: 'none', border: 'none', color: it.done ? '#4ade80' : '#94a3b8', cursor: 'pointer', padding: 0, display: 'flex' }}
                    >
                      {it.done ? <CheckSquare size={18} /> : <Square size={18} />}
                    </button>
                    <input
                      type="text"
                      value={it.text}
                      onChange={(e) => setChecklistItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)))}
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        color: it.done ? '#64748b' : '#f8fafc',
                        textDecoration: it.done ? 'line-through' : 'none',
                        fontSize: '14px',
                        fontWeight: 600,
                        outline: 'none'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setChecklistItems((prev) => prev.filter((x) => x.id !== it.id))}
                      style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '2px' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}

                {/* + List item row (Google Keep style) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
                  <Plus size={18} style={{ color: '#a78bfa', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={newChecklistInput}
                    onChange={(e) => setNewChecklistInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                    placeholder="List item (tap + or Enter)"
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: 600,
                      outline: 'none'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    style={{
                      background: 'rgba(167, 139, 250, 0.22)',
                      border: '1px solid rgba(167, 139, 250, 0.45)',
                      color: '#ddd6fe',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    + Add
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#cbd5e1', marginBottom: '6px' }}>
                  {draftPayload?.mediaBase64 ? '✍️ Caption / Message for Telegram' : '✍️ Write Personal Note / Message for Telegram'}
                </label>
                <textarea
                  rows={3}
                  value={captionText}
                  onChange={(e) => setCaptionText(e.target.value)}
                  placeholder="Type reminder or photo message..."
                  style={{
                    width: '100%',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 600,
                    outline: 'none',
                    resize: 'vertical'
                  }}
                />
              </div>
            )}

            {/* Sender Name Quick Field */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#38bdf8', marginBottom: '5px' }}>
                👤 From Name (appears in Telegram message header)
              </label>
              <input
                type="text"
                value={senderNameInput}
                onChange={(e) => setSenderNameInput(e.target.value)}
                placeholder="Any name e.g. Personal Reminder, Shadow, Het..."
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(56,189,248,0.3)',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
            </div>

            {/* 4 Quick Schedule Choices: Every Min, Every Hour, Every Day, Manual */}
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#fbbf24', marginBottom: '8px' }}>
                ⏰ When should this arrive in Telegram?
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '8px' }}>
                {[
                  { id: 'every_min', label: 'Every Min', sub: '1 min' },
                  { id: 'every_hour', label: 'Every Hour', sub: '1 hour' },
                  { id: 'every_day', label: 'Every Day', sub: 'Daily' }
                ].map((opt) => {
                  const active = scheduleType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScheduleType(opt.id)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '12px',
                        border: active ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.14)',
                        background: active ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.05)',
                        color: active ? '#fde68a' : '#cbd5e1',
                        cursor: 'pointer',
                        textAlign: 'center'
                      }}
                    >
                      <div style={{ fontSize: '12px', fontWeight: 900 }}>{opt.label}</div>
                      <div style={{ fontSize: '10px', opacity: 0.75, marginTop: '2px' }}>{opt.sub}</div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setScheduleType('manual')}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: scheduleType === 'manual' ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.14)',
                  background: scheduleType === 'manual' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.05)',
                  color: scheduleType === 'manual' ? '#bae6fd' : '#cbd5e1',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '12.5px',
                  fontWeight: 800
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={15} />
                  <span>Manual (Pick Exact Date &amp; Time)</span>
                </span>
                <span style={{ fontSize: '11px', color: '#38bdf8' }}>1-Time Exact</span>
              </button>

              {scheduleType === 'manual' && (
                <div style={{ marginTop: '8px' }}>
                  <input
                    type="datetime-local"
                    value={manualDateTime}
                    onChange={(e) => setManualDateTime(e.target.value)}
                    style={{
                      width: '100%',
                      background: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      borderRadius: '10px',
                      padding: '9px 12px',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: 700,
                      outline: 'none'
                    }}
                  />
                </div>
              )}
            </div>

            {scheduleType !== 'manual' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.04)', padding: '8px 10px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#94a3b8', flex: 1 }}>Delivery Mode:</span>
                <button
                  type="button"
                  onClick={() => setSendMode('once')}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    background: sendMode === 'once' ? '#38bdf8' : 'rgba(255,255,255,0.08)',
                    color: sendMode === 'once' ? '#082f49' : '#cbd5e1',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer'
                  }}
                >
                  Send Once (1x)
                </button>
                <button
                  type="button"
                  onClick={() => setSendMode('repeat')}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    background: sendMode === 'repeat' ? '#f59e0b' : 'rgba(255,255,255,0.08)',
                    color: sendMode === 'repeat' ? '#0b0f19' : '#cbd5e1',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Repeat size={11} />
                  <span>Repeat</span>
                </button>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: '#cbd5e1', fontWeight: 700, cursor: 'pointer' }}>
              <input type="checkbox" checked={alsoSaveNote} onChange={(e) => setAlsoSaveNote(e.target.checked)} />
              <span>Also save to Keep Notes pad</span>
            </label>

            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleScheduleSubmit(false)}
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  fontSize: '13px',
                  fontWeight: 900,
                  cursor: isSubmitting ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Clock size={15} />
                <span>{isSubmitting ? 'Saving...' : 'Schedule Telegram (1x)'}</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleScheduleSubmit(true)}
                title="Send once to Telegram personal chat right now"
                style={{
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: '#fbbf24',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  fontSize: '12.5px',
                  fontWeight: 900,
                  cursor: isSubmitting ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Send size={14} />
                <span>Send Now</span>
              </button>
            </div>
          </div>
        )}

        {/* ===================================================
            MODE 2: LIST VIEW (Telegram Scheduled + Keep Notes)
           =================================================== */}
        {mode === 'list' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setListSubTab('telegram')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '10px',
                  border: 'none',
                  background: listSubTab === 'telegram' ? '#38bdf8' : 'rgba(255,255,255,0.08)',
                  color: listSubTab === 'telegram' ? '#082f49' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: 'pointer'
                }}
              >
                Telegram Queue ({schedules.length})
              </button>
              <button
                type="button"
                onClick={() => setListSubTab('notes')}
                style={{
                  flex: 1,
                  padding: '8px',
                  borderRadius: '10px',
                  border: 'none',
                  background: listSubTab === 'notes' ? '#f59e0b' : 'rgba(255,255,255,0.08)',
                  color: listSubTab === 'notes' ? '#0b0f19' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: 'pointer'
                }}
              >
                Keep Notes ({(notesList || []).length})
              </button>
              <button
                type="button"
                onClick={fetchSchedules}
                title="Refresh"
                style={{
                  padding: '8px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#ffffff',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
              </button>
            </div>

            {listSubTab === 'telegram' ? (
              <>
                {/* Full History Filter Bar (First to Last + Dedicated Done Section) */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: `All (${schedules.length})` },
                    { id: 'pending', label: `Active (${schedules.filter(s => s.status === 'pending' || s.status === 'processing').length})` },
                    { id: 'sent', label: `Sent (${schedules.filter(s => s.status === 'sent').length})` },
                    { id: 'done', label: `✅ Done (${schedules.filter(s => s.status === 'done').length})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        border: historyFilter === f.id
                          ? `1px solid ${f.id === 'done' ? '#4ade80' : '#38bdf8'}`
                          : '1px solid rgba(255,255,255,0.12)',
                        background: historyFilter === f.id
                          ? (f.id === 'done' ? 'rgba(34,197,94,0.2)' : 'rgba(56,189,248,0.18)')
                          : 'rgba(255,255,255,0.04)',
                        color: historyFilter === f.id ? (f.id === 'done' ? '#86efac' : '#bae6fd') : '#94a3b8',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '52vh', overflowY: 'auto' }}>
                  {loadingList ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '12.5px' }}>Loading full history...</div>
                  ) : (() => {
                    const filteredSchedules = schedules.filter((item) => {
                      if (historyFilter === 'pending') return item.status === 'pending' || item.status === 'processing';
                      if (historyFilter === 'sent') return item.status === 'sent';
                      if (historyFilter === 'done') return item.status === 'done';
                      return true;
                    });
                    if (filteredSchedules.length === 0) {
                      return (
                        <div style={{ textAlign: 'center', padding: '28px 16px', color: '#94a3b8', fontSize: '12.5px', background: 'rgba(255,255,255,0.03)', borderRadius: '14px' }}>
                          No items in this view yet.
                        </div>
                      );
                    }
                    return filteredSchedules.map((item, idx) => (
                      <div
                        key={item._id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px',
                          borderRadius: '14px',
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        {item.mediaBase64 ? (
                          item.mediaMime?.startsWith('video/') ? (
                            <div style={{ width: '48px', height: '48px', borderRadius: '10px', background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>🎬</div>
                          ) : (
                            <img src={item.mediaBase64} alt="" style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }} />
                          )
                        ) : (
                          <div style={{ width: '48px', height: '48px', borderRadius: '10px', background: 'rgba(56,189,248,0.16)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <FileText size={20} />
                          </div>
                        )}

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            #{filteredSchedules.length - idx} • {item.text || item.mediaName || 'Photo / Media Item'}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px', fontSize: '10.5px', fontWeight: 700 }}>
                            <span style={{ padding: '2px 7px', borderRadius: '999px', background: 'rgba(56,189,248,0.16)', color: '#38bdf8' }}>
                              {scheduleLabels[item.scheduleType] || item.scheduleType} ({item.sendMode === 'repeat' ? 'Repeat' : '1x'})
                            </span>
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: item.status === 'done' ? 'rgba(34,197,94,0.24)' : item.status === 'sent' ? 'rgba(56,189,248,0.18)' : item.status === 'failed' ? 'rgba(239,68,68,0.18)' : 'rgba(245,158,11,0.18)',
                                color: item.status === 'done' ? '#4ade80' : item.status === 'sent' ? '#38bdf8' : item.status === 'failed' ? '#f87171' : '#fbbf24'
                              }}
                            >
                              {item.status === 'done'
                                ? `✅ Done (${item.sentCount || 0}x)`
                                : item.status === 'sent'
                                  ? `✓ Sent (${item.sentCount || 1}x)`
                                  : item.status === 'failed'
                                    ? '⚠️ Failed'
                                    : `⏳ ${formatScheduleTime(item.nextRunAt)}`}
                            </span>
                          </div>
                          <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            <span>Set: {formatScheduleTime(item.createdAt)}</span>
                            {item.lastSentAt && <span style={{ color: '#bae6fd' }}>Sent: {formatScheduleTime(item.lastSentAt)}</span>}
                            {item.doneAt && <span style={{ color: '#86efac' }}>Done: {formatScheduleTime(item.doneAt)}</span>}
                            {item.senderName && <span>From: {item.senderName}</span>}
                          </div>
                          {item.lastError && (
                            <div style={{ fontSize: '10px', color: '#fca5a5', marginTop: '3px' }}>{item.lastError}</div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {item.status !== 'done' && (
                            <button
                              type="button"
                              onClick={() => handleMarkDoneItem(item._id)}
                              title="Mark Done & Stop Repeating"
                              style={{
                                padding: '6px 8px',
                                borderRadius: '8px',
                                border: 'none',
                                background: 'rgba(34,197,94,0.2)',
                                color: '#4ade80',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                              }}
                            >
                              <CheckCircle2 size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSendNowItem(item._id)}
                            title="Send Now"
                            style={{
                              padding: '6px 8px',
                              borderRadius: '8px',
                              border: 'none',
                              background: 'rgba(56,189,248,0.2)',
                              color: '#38bdf8',
                              cursor: 'pointer'
                            }}
                          >
                            <Send size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item._id)}
                            title="Delete"
                            style={{
                              padding: '6px 8px',
                              borderRadius: '8px',
                              border: 'none',
                              background: 'rgba(239,68,68,0.16)',
                              color: '#f87171',
                              cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '55vh', overflowY: 'auto' }}>
                {(notesList || []).map((n, idx) => (
                  <div
                    key={n.id || idx}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <strong style={{ fontSize: '13px', color: '#ffffff' }}>
                        {n.pinned ? '📌 ' : '📝 '}{n.title || 'Untitled Note'}
                      </strong>
                      {n.date && <span style={{ fontSize: '10px', color: '#94a3b8' }}>{n.date}</span>}
                    </div>
                    {n.content && (
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.4 }}>
                        {n.content}
                      </p>
                    )}
                  </div>
                ))}
                {onOpenFullNotes && (
                  <button
                    type="button"
                    onClick={() => { onClose(); onOpenFullNotes(); }}
                    style={{
                      marginTop: '4px',
                      width: '100%',
                      padding: '10px',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                      color: '#0b0f19',
                      fontWeight: 900,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    Open Full Keep Notes Manager ➔
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ===================================================
            MODE 3: TELEGRAM SENDER NAME & BOT SETTINGS
           =================================================== */}
        {mode === 'setup' && (
          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', fontSize: '11.5px', color: '#bae6fd', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} style={{ color: '#38bdf8', flexShrink: 0 }} />
              <span>
                <strong>100% Safe Official Telegram DM:</strong> Zero QR scans, zero &quot;Ubuntu&quot; Linked Devices. Your phone rings with a real Telegram personal message notification!
              </span>
            </div>

            {tgConfig.connected && (
              <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#86efac', fontWeight: 800 }}>
                <CheckCircle2 size={16} style={{ color: '#4ade80' }} />
                <span>Active Sender: {tgConfig.botName || 'Bot'} (@{tgConfig.botUsername})</span>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#cbd5e1', marginBottom: '5px' }}>
                👤 Sender Display Name (Changes Telegram Chat Contact Name!)
              </label>
              <input
                type="text"
                value={senderNameInput}
                onChange={(e) => setSenderNameInput(e.target.value)}
                placeholder="e.g. Het Personal, Reminder, Office..."
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#cbd5e1', marginBottom: '5px' }}>
                🆔 Your Telegram Chat ID or @Username
              </label>
              <input
                type="text"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value)}
                placeholder="1418347247 or @Me_shadow5"
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#cbd5e1', marginBottom: '5px' }}>
                🤖 Optional: Custom @BotFather Token (if you want a custom @username too)
              </label>
              <input
                type="password"
                value={customBotTokenInput}
                onChange={(e) => setCustomBotTokenInput(e.target.value)}
                placeholder={tgConfig.usingCustomToken ? 'Custom token saved (leave blank to keep)' : 'Leave blank to use default bot'}
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  outline: 'none'
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 900,
                cursor: isSubmitting ? 'wait' : 'pointer'
              }}
            >
              {isSubmitting ? 'Saving...' : 'Save Telegram Name & Settings'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
