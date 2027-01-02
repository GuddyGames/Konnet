import { useState, useEffect, useRef, useCallback } from 'react';
import { useUser } from '../context/UserContext';
import { getConversation, sendSupabaseMessage, markConversationRead, subscribeToConversation } from '../utils/supabaseMessages';
import { getChatMediaKind, isChatMediaMessage, parseChatMediaMessage, uploadChatMedia, getChatMediaSignedUrl } from '../utils/chatMedia';
import { supabase } from '../lib/supabase';
import { addNotification } from '../utils/supabaseNotifications';
import { formatTime } from '../utils/helpers';
import Avatar from '../components/common/Avatar';
import { listenToUserPresence } from '../utils/supabasePresence';
import PresenceDot from '../components/common/PresenceDot';
import AudioCall from '../components/call/AudioCall';
import RequestBar from '../components/common/RequestBar';
import VideoCall from '../components/call/VideoCall';


const VoiceNote = ({ url, isMe, fileName }) => {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const bars = [12,22,30,18,10,25,34,42,28,50,62,40,24,48,58,36,22,14,30,44,26,18,12,24,32,20,14,26,18,10];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const update = () => setCurrent(audio.currentTime || 0);
    const metadata = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const ended = () => { setPlaying(false); setCurrent(0); };
    audio.addEventListener('timeupdate', update);
    audio.addEventListener('loadedmetadata', metadata);
    audio.addEventListener('ended', ended);
    return () => {
      audio.removeEventListener('timeupdate', update);
      audio.removeEventListener('loadedmetadata', metadata);
      audio.removeEventListener('ended', ended);
    };
  }, [url]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try { await audio.play(); setPlaying(true); } catch (error) { console.error('Voice note playback failed:', error); }
    } else { audio.pause(); setPlaying(false); }
  };
  const time = value => {
    const seconds = Math.max(0, Math.floor(value || 0));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  const progress = duration ? current / duration : 0;

  return <div className={'konnet-voice-note ' + (isMe ? 'is-sent' : 'is-received')}>
    <audio ref={audioRef} src={url} preload="metadata"/>
    <button type="button" onClick={toggle} className="konnet-voice-play" aria-label={playing ? 'Pause voice note' : 'Play voice note'}>
      {playing ? <svg viewBox="0 0 24 24"><path d="M8 5h3v14H8zM15 5h3v14h-3z" fill="currentColor"/></svg> : <svg viewBox="0 0 24 24"><path d="M7 4.8v14.4L19 12z" fill="currentColor"/></svg>}
    </button>
    <div className="konnet-voice-wave" role="progressbar" aria-label="Voice note progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
      {bars.map((height,index) => <span key={index} style={{height:height + '%',opacity:index / bars.length <= progress ? 1 : .48}}/>)}
    </div>
    <span className="konnet-voice-duration">{time(duration || current)}</span>
    {!isMe && <a className="konnet-voice-download" href={url} download={fileName || 'voice-note'} aria-label="Download voice note" title="Download voice note"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></a>}
  </div>;
};

const icon = (path) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{path}</svg>;

export default function Chat({ conversationId, navigate }) {
  const { currentUser } = useUser();
  const [messages, setMessages] = useState([]);
  const [other, setOther] = useState(null);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mediaUrls, setMediaUrls] = useState({});
  const [recording, setRecording] = useState(false);
  const [call, setCall] = useState(null);
  const [callStatus, setCallStatus] = useState('');
  const [callError, setCallError] = useState('');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callControlsVisible, setCallControlsVisible] = useState(true);
  const [showCallMore, setShowCallMore] = useState(false);
  const [remoteCameraOff, setRemoteCameraOff] = useState(false);
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [receipt, setReceipt] = useState({});
  const [online, setOnline] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [frontCamera, setFrontCamera] = useState(true);
  const mediaStateRef = useRef({ camera: false, mic: false });
  const bottomRef = useRef();
  const threadRef = useRef(null);
  const shouldStickToBottom = useRef(true);
  const [showLatestButton, setShowLatestButton] = useState(false);
  const fileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const recorderStreamRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const localIceQueueRef = useRef([]);
  const localVideoRef = useRef(null);
  const callRef = useRef(null);
  const pendingIceRef = useRef([]);
  const callChannelRef = useRef(null);
  const iceChannelRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const callControlChannelRef = useRef(null);
  const callStartedAtRef = useRef(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => document.documentElement.style.setProperty('--keyboard-inset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
    update(); viewport.addEventListener('resize', update); viewport.addEventListener('scroll', update); window.addEventListener('orientationchange', update);
    return () => { viewport.removeEventListener('resize', update); viewport.removeEventListener('scroll', update); window.removeEventListener('orientationchange', update); document.documentElement.style.removeProperty('--keyboard-inset'); };
  }, []);

  useEffect(() => {
    if (!conversationId || !currentUser?.id) return;
    let active = true;
    const load = async () => {
      setLoading(true); setError('');
      try {
        const { data: conversation, error: conversationError } = await supabase.from('conversations').select('id,direct_user_one,direct_user_two').eq('id', conversationId).single();
        if (conversationError) throw conversationError;
        const otherId = conversation.direct_user_one === currentUser.id ? conversation.direct_user_two : conversation.direct_user_one;
        const [{ data: profile, error: profileError }, initialMessages] = await Promise.all([
          supabase.from('profiles').select('id,username,display_name,bio,avatar_url,is_private,created_at').eq('id', otherId).maybeSingle(),
          getConversation(conversationId),
        ]);
        if (profileError) throw profileError;
        if (!profile) throw new Error('This conversation participant is unavailable.');
        if (!active) return;
        setOther({ id: profile.id, username: profile.username, name: profile.display_name || profile.username, bio: profile.bio || '', avatarImage: profile.avatar_url || null, isPrivate: Boolean(profile.is_private) });
        setMessages(initialMessages);
        await markConversationRead(conversationId, currentUser.id);
        setLoading(false);
      } catch (err) {
        console.error('Could not load conversation:', err);
        if (active) { setError('Could not open this conversation. Check your connection and try again.'); setLoading(false); }
      }
    };
    load();
    const unsubscribe = subscribeToConversation(conversationId, async row => {
      if (!active || row.deleted_at) return;
      setMessages(previous => previous.some(message => message.id === row.id) ? previous : [...previous, { id: row.id, fromId: row.sender_id, text: row.content, timestamp: row.created_at }]);
      if (row.sender_id !== currentUser.id) markConversationRead(conversationId, currentUser.id).catch(err => console.error('Read receipt failed:', err));
    });
    return () => { active = false; unsubscribe(); };
  }, [conversationId, currentUser?.id]);

  useEffect(() => {
    if (!conversationId || !currentUser?.id) return;
    let active = true;
    supabase.from('call_sessions').select('*')
      .eq('conversation_id', conversationId)
      .eq('callee_id', currentUser.id)
      .eq('status', 'ringing')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: callLookupError }) => {
        if (callLookupError) {
          console.warn('Could not check incoming calls:', callLookupError);
          return;
        }
        if (active && data && !callRef.current) {
          callRef.current = data;
          setCall(data);
          setCallMinimized(false);
          setCallControlsVisible(true);
          setCallStatus('Incoming ' + data.call_type + ' call');
        }
      });
    return () => { active = false; };
  }, [conversationId, currentUser?.id]);

  useEffect(() => {
    let active = true;
    messages.forEach(async message => {
      if (!isChatMediaMessage(message.text)) return;
      const media = parseChatMediaMessage(message.text);
      if (!media?.storagePath || mediaUrls[message.id]) return;
      try {
        const url = await getChatMediaSignedUrl(media.storagePath);
        if (active) setMediaUrls(previous => ({ ...previous, [message.id]: url }));
      } catch (err) {
        console.error('Could not load chat attachment:', err);
      }
    });
    return () => { active = false; };
  }, [messages, mediaUrls]);

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    if (shouldStickToBottom.current) {
      thread.scrollTo({ top: thread.scrollHeight, behavior: messages.length > 1 ? 'smooth' : 'auto' });
      setShowLatestButton(false);
    } else setShowLatestButton(true);
  }, [messages.length]);

  const handleThreadScroll = () => {
    const thread = threadRef.current;
    if (!thread) return;
    const distance = thread.scrollHeight - thread.scrollTop - thread.clientHeight;
    shouldStickToBottom.current = distance < 100;
    setShowLatestButton(distance >= 100);
  };
  const scrollToLatest = () => {
    shouldStickToBottom.current = true;
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
    setShowLatestButton(false);
  };

  const send = async () => {
    const content = input.trim();
    if (!content || !currentUser?.id || sending) return;
    setSending(true); setInput('');
    try {
      const sent = await sendSupabaseMessage(conversationId, currentUser.id, content);
      setMessages(previous => previous.some(message => message.id === sent.id) ? previous : [...previous, sent]);
      if (other?.id) {
        try { await addNotification(other.id, currentUser.id, 'message'); }
        catch (notificationError) { console.error('Could not create message notification:', notificationError); }
      }
    } catch (err) {
      console.error('Failed to send Supabase message:', err); setInput(content); setError(err.code === 'P0001' ? err.message : 'Message was not sent. Please try again.');
    } finally { setSending(false); }
  };

  const sendFile = async file => {
    if (!file || sending) return;
    const kind = getChatMediaKind(file);
    if (!kind) { setError('Choose a supported photo, video, audio or document file.'); return; }
    setSending(true); setError('');
    try {
      const content = await uploadChatMedia({ conversationId, userId: currentUser.id, file, kind });
      const sent = await sendSupabaseMessage(conversationId, currentUser.id, content);
      setMessages(previous => previous.some(message => message.id === sent.id) ? previous : [...previous, sent]);
    } catch (err) {
      console.error('Chat attachment failed:', err);
      setError(err.message || 'Attachment could not be sent. Check the message-media bucket and try again.');
    } finally { setSending(false); }
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Voice recording is not supported in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorderStreamRef.current = stream;
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type)) || '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        recorderStreamRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size) return;
        const extension = blob.type.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `voice-note-${Date.now()}.${extension}`, { type: blob.type });
        await sendFile(file);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err) {
      setError(err.message || 'Microphone permission is required to record a voice note.');
    }
  };
  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const cleanupCall = useCallback(() => {
    setCallMinimized(false);
    if (callChannelRef.current) supabase.removeChannel(callChannelRef.current);
    if (iceChannelRef.current) supabase.removeChannel(iceChannelRef.current);
    callChannelRef.current = null;
    iceChannelRef.current = null;
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    localIceQueueRef.current = [];
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    pendingIceRef.current = [];
    callRef.current = null;
    callControlChannelRef.current = null;
    callStartedAtRef.current = null;
    setCallSeconds(0);
    setRemoteCameraOff(false);
    setRemoteVideoReady(false);
    setCall(null);
    setCallStatus('');
    setMuted(false);
    setCameraOff(false);
    setLocalStream(null);
    setRemoteStream(null);
    setRemoteMuted(false);
    setFrontCamera(true);
    setSpeakerOn(true);
    mediaStateRef.current = { camera: false, mic: false };
  }, []);

  const addPendingIce = useCallback(async pc => {
    if (!pc.remoteDescription) return;
    const pending = pendingIceRef.current.splice(0);
    for (const candidate of pending) {
      try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (err) { console.warn('ICE candidate skipped:', err); }
    }
  }, []);

  const sendControl = (type, off) => {
    mediaStateRef.current[type] = off;
    const channel = callControlChannelRef.current;
    if (channel?.readyState === 'open') channel.send(JSON.stringify({ type, off }));
  };

  // Tells each side when the other turns their camera or microphone off.
  const wireControls = useCallback(channel => {
    callControlChannelRef.current = channel;
    channel.onopen = () => Object.entries(mediaStateRef.current)
      .forEach(([type, off]) => channel.send(JSON.stringify({ type, off })));
    channel.onmessage = message => {
      try {
        const data = JSON.parse(message.data);
        if (data.type === 'camera') setRemoteCameraOff(Boolean(data.off));
        if (data.type === 'mic') setRemoteMuted(Boolean(data.off));
      } catch (err) { console.warn('Unreadable call message:', err); }
    };
  }, []);

  // Voice and video calls both play the other person through the same audio player.
  useEffect(() => {
    const audio = remoteAudioRef.current;
    if (!audio || !remoteStream) return undefined;
    audio.srcObject = remoteStream;
    audio.muted = !speakerOn;
    const play = () => audio.play().catch(err => console.warn('Call audio is waiting for a tap:', err));
    play();
    document.addEventListener('pointerup', play);
    return () => document.removeEventListener('pointerup', play);
  }, [remoteStream, speakerOn]);

  useEffect(() => listenToUserPresence(other?.id, setOnline), [other?.id]);

  // Live updates arrive instantly; the 4-second check covers dropped connections.
  useEffect(() => {
    if (!conversationId || !currentUser?.id) return undefined;
    let active = true;
    const sync = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const [rows, receipts] = await Promise.all([getConversation(conversationId), supabase.rpc('chat_receipts', { chat: conversationId })]);
        if (!active) return;
        setReceipt(receipts.data?.[0] || {});
        setMessages(previous => {
          const known = new Set(previous.map(m => m.id));
          const fresh = rows.filter(m => !known.has(m.id));
          if (!fresh.length) return previous;
          if (fresh.some(m => m.fromId !== currentUser.id)) markConversationRead(conversationId, currentUser.id).catch(console.error);
          return [...previous, ...fresh];
        });
      } catch (err) { console.warn('Could not refresh chat:', err); }
    };
    const seen = () => { if (document.visibilityState === 'visible') { markConversationRead(conversationId, currentUser.id).catch(console.error); sync(); } };
    const channel = supabase.channel(`receipts-${conversationId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` }, sync)
      .subscribe();
    sync();
    const timer = setInterval(sync, 4000);
    document.addEventListener('visibilitychange', seen);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', seen); supabase.removeChannel(channel); };
  }, [conversationId, currentUser?.id]);

  const tick = message => {
    const sent = new Date(message.timestamp).getTime();
    if (new Date(receipt.read_at || 0).getTime() >= sent) return <span className="wa-tick is-read" aria-label="Read">✓✓</span>;
    if (online || new Date(receipt.delivered_at || 0).getTime() >= sent) return <span className="wa-tick" aria-label="Delivered">✓✓</span>;
    return <span className="wa-tick" aria-label="Sent">✓</span>;
  };

  const setupPeer = useCallback(async (session, stream, isCaller) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
    });
    peerRef.current = pc;
    pc.ondatachannel = event => {
      if (event.channel.label !== 'konnet-call-controls') return;
      wireControls(event.channel);
    };
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pc.ontrack = event => {
      const [remoteStream] = event.streams;
      setRemoteStream(remoteStream);
      if (session.call_type === 'video') {
        const videoTrack = remoteStream.getVideoTracks()[0];
        setRemoteVideoReady(Boolean(videoTrack && videoTrack.readyState === 'live' && !videoTrack.muted));
        if (videoTrack) {
          videoTrack.onunmute = () => setRemoteVideoReady(true);
          videoTrack.onmute = () => setRemoteVideoReady(false);
          videoTrack.onended = () => setRemoteVideoReady(false);
        }
      }
      if (session.call_type === 'voice' && remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
    };
    pc.onicecandidate = async event => {
      if (!event.candidate || !callRef.current?.id) return;
      const { error: iceError } = await supabase.from('call_ice_candidates').insert({
        call_id: callRef.current.id, sender_id: currentUser.id, candidate: event.candidate.toJSON(),
      });
      if (iceError) console.error('Could not send call network candidate:', iceError);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setCallStatus('Connected');
      if (['failed', 'disconnected'].includes(pc.connectionState)) setCallStatus('Reconnecting…');
    };
    if (isCaller) {
      pc.onicecandidate = event => {
        if (event.candidate) localIceQueueRef.current.push(event.candidate.toJSON());
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      return { pc, offer: pc.localDescription.toJSON() };
    }
    await pc.setRemoteDescription(new RTCSessionDescription(session.offer));
    await addPendingIce(pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return { pc, answer: pc.localDescription.toJSON() };
  }, [currentUser?.id, addPendingIce, wireControls]);

  const startCall = async type => {
    if (!other || callRef.current) return;
    setCallError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('Calls require a supported browser and a secure HTTPS connection.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      localStreamRef.current = stream;
      setLocalStream(stream);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const sessionBase = { conversation_id: conversationId, caller_id: currentUser.id, callee_id: other.id, call_type: type };
      const placeholder = { id: null, ...sessionBase, status: 'ringing' };
      callRef.current = placeholder;
      setCall(placeholder);
      setCallMinimized(false);
      setCallControlsVisible(true);
      setCallStatus('Calling…');
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] });
      peerRef.current = pc;
      const controlChannel = pc.createDataChannel('konnet-call-controls');
      wireControls(controlChannel);
      stream.getTracks().forEach(track => pc.addTrack(track, stream));
      pc.ontrack = event => {
        const remoteStream = event.streams[0];
        setRemoteStream(remoteStream);
        if (type === 'video') {
          const videoTrack = remoteStream.getVideoTracks()[0];
          setRemoteVideoReady(Boolean(videoTrack && videoTrack.readyState === 'live' && !videoTrack.muted));
          if (videoTrack) {
            videoTrack.onunmute = () => setRemoteVideoReady(true);
            videoTrack.onmute = () => setRemoteVideoReady(false);
            videoTrack.onended = () => setRemoteVideoReady(false);
          }
        }
        if (type === 'voice' && remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };
      pc.onicecandidate = event => {
        if (event.candidate) localIceQueueRef.current.push(event.candidate.toJSON());
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const { data, error: insertError } = await supabase.from('call_sessions').insert({ ...sessionBase, offer: pc.localDescription.toJSON() }).select('*').single();
      if (insertError) throw insertError;
      callRef.current = data;
      setCall(data);
      callTimeoutRef.current = setTimeout(async () => {
        const activeCall = callRef.current;
        if (activeCall?.id === data.id && activeCall.status === 'ringing') {
          await supabase.from('call_sessions').update({ status: 'missed', ended_at: new Date().toISOString() }).eq('id', data.id);
          cleanupCall();
        }
      }, 45000);
      pc.onicecandidate = async event => {
        if (!event.candidate || !data.id) return;
        const { error: iceError } = await supabase.from('call_ice_candidates').insert({ call_id: data.id, sender_id: currentUser.id, candidate: event.candidate.toJSON() });
        if (iceError) console.error('Could not send call network candidate:', iceError);
      };
      const queuedCandidates = localIceQueueRef.current.splice(0);
      if (queuedCandidates.length) {
        const { error: queuedIceError } = await supabase.from('call_ice_candidates').insert(queuedCandidates.map(candidate => ({ call_id: data.id, sender_id: currentUser.id, candidate })));
        if (queuedIceError) console.error('Could not send queued call candidates:', queuedIceError);
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setCallStatus('Connected');
        if (['failed', 'disconnected'].includes(pc.connectionState)) setCallStatus('Reconnecting…');
      };
      const callChannel = supabase.channel(`call-session-${data.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_sessions', filter: `id=eq.${data.id}` }, async payload => {
          const updated = payload.new;
          if (updated.status === 'accepted' && updated.answer && !pc.remoteDescription) {
            if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
            callRef.current = updated;
            setCall(updated);
            await pc.setRemoteDescription(new RTCSessionDescription(updated.answer));
            await addPendingIce(pc);
            setCallStatus('Connecting…');
          }
          if (['rejected', 'ended', 'missed'].includes(updated.status)) cleanupCall();
        }).subscribe();
      callChannelRef.current = callChannel;
      const iceChannel = supabase.channel(`call-ice-${data.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_ice_candidates', filter: `call_id=eq.${data.id}` }, async payload => {
          if (payload.new.sender_id === currentUser.id) return;
          if (pc.remoteDescription) {
            try { await pc.addIceCandidate(new RTCIceCandidate(payload.new.candidate)); } catch (err) { console.warn('ICE candidate skipped:', err); }
          } else pendingIceRef.current.push(payload.new.candidate);
        }).subscribe();
      iceChannelRef.current = iceChannel;
      const { data: currentCall } = await supabase.from('call_sessions').select('status,answer').eq('id', data.id).maybeSingle();
      if (currentCall?.status === 'accepted' && currentCall.answer && !pc.remoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(currentCall.answer));
        await addPendingIce(pc);
      }
      const { data: existingIce } = await supabase.from('call_ice_candidates').select('candidate,sender_id').eq('call_id', data.id);
      (existingIce || []).filter(row => row.sender_id !== currentUser.id).forEach(row => pendingIceRef.current.push(row.candidate));
    } catch (err) {
      console.error('Could not start call:', err);
      setCallError(err.message || 'Could not start the call. Check permissions and Supabase setup.');
      cleanupCall();
    }
  };

  const acceptCall = async () => {
    const session = callRef.current;
    if (!session?.id || !session.offer) return;
    setCallError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: session.call_type === 'video' });
      localStreamRef.current = stream;
      setLocalStream(stream);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const { pc, answer } = await setupPeer(session, stream, false);
      const { error: updateError } = await supabase.from('call_sessions').update({ answer, status: 'accepted', updated_at: new Date().toISOString() }).eq('id', session.id);
      if (updateError) throw updateError;
      const acceptedSession = { ...session, answer, status: 'accepted' };
      callRef.current = acceptedSession;
      setCall(acceptedSession);
      callStartedAtRef.current = Date.now();
      setCallSeconds(0);
      setCallStatus('Connecting…');
      const callChannel = supabase.channel(`call-session-${session.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_sessions', filter: `id=eq.${session.id}` }, payload => {
          if (['ended', 'rejected', 'missed'].includes(payload.new.status)) cleanupCall();
        }).subscribe();
      callChannelRef.current = callChannel;
      const iceChannel = supabase.channel(`call-ice-${session.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_ice_candidates', filter: `call_id=eq.${session.id}` }, async payload => {
          if (payload.new.sender_id === currentUser.id) return;
          if (pc.remoteDescription) {
            try { await pc.addIceCandidate(new RTCIceCandidate(payload.new.candidate)); } catch (err) { console.warn('ICE candidate skipped:', err); }
          } else pendingIceRef.current.push(payload.new.candidate);
        }).subscribe();
      iceChannelRef.current = iceChannel;
      const { data: existingIce } = await supabase.from('call_ice_candidates').select('candidate,sender_id').eq('call_id', session.id);
      (existingIce || []).filter(row => row.sender_id !== currentUser.id).forEach(row => pendingIceRef.current.push(row.candidate));
      await addPendingIce(pc);
    } catch (err) {
      console.error('Could not accept call:', err);
      setCallError(err.message || 'Could not accept this call.');
    }
  };

  const declineCall = async () => {
    const session = callRef.current;
    if (session?.id) await supabase.from('call_sessions').update({ status: 'rejected', ended_at: new Date().toISOString() }).eq('id', session.id);
    cleanupCall();
  };
  const endCall = async () => {
    const session = callRef.current;
    if (session?.id) await supabase.from('call_sessions').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', session.id);
    cleanupCall();
  };

  useEffect(() => {
    if (!conversationId || !currentUser?.id) return;
    let active = true;
    const channel = supabase.channel(`incoming-calls-${conversationId}-${currentUser.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_sessions', filter: `conversation_id=eq.${conversationId}` }, async payload => {
        if (!active) return;
        const session = payload.new;
        if (payload.eventType === 'INSERT' && session.callee_id === currentUser.id && session.status === 'ringing') {
          const { data: row } = await supabase.from('call_sessions').select('*').eq('id', session.id).maybeSingle();
          if (!active || !row) return;
          callRef.current = row;
          setCall(row);
          setCallMinimized(false);
          setCallControlsVisible(true);
          setCallStatus('Incoming ' + row.call_type + ' call');
        }
        if (payload.eventType === 'UPDATE' && session.id === callRef.current?.id && ['ended', 'rejected', 'missed'].includes(session.status)) cleanupCall();
      }).subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [conversationId, currentUser?.id, cleanupCall]);

  useEffect(() => {
    if (!call) return;
    if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    if (call.status === 'accepted' && !callStartedAtRef.current) callStartedAtRef.current = Date.now();
    const timer = window.setInterval(() => {
      if (callStartedAtRef.current) setCallSeconds(Math.floor((Date.now() - callStartedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [call]);

  useEffect(() => () => {
    recorderStreamRef.current?.getTracks().forEach(track => track.stop());
    cleanupCall();
  }, [cleanupCall]);

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
    sendControl('mic', next);
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    localStreamRef.current?.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
    sendControl('camera', next);
  };
  const toggleSpeaker = () => {
    const next = !speakerOn;
    if (remoteAudioRef.current) remoteAudioRef.current.muted = !next;
    setSpeakerOn(next);
  };
  const switchCamera = async () => {
    try {
      const oldTrack = localStreamRef.current?.getVideoTracks?.()[0];
      const nextFacing = oldTrack?.getSettings?.().facingMode === 'environment' ? 'user' : 'environment';
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: nextFacing } }, audio: false });
      const nextTrack = stream.getVideoTracks()[0];
      const sender = peerRef.current?.getSenders?.().find(item => item.track?.kind === 'video');
      if (sender) await sender.replaceTrack(nextTrack);
      if (oldTrack) { localStreamRef.current.removeTrack(oldTrack); oldTrack.stop(); }
      localStreamRef.current?.addTrack(nextTrack);
      nextTrack.enabled = !cameraOff;
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setFrontCamera(nextFacing === 'user');
    } catch (err) { setCallError(err.message || 'Could not switch camera.'); }
  };
  const openVideoPictureInPicture = async () => {
    try {
      if (remoteVideoRef.current?.requestPictureInPicture) await remoteVideoRef.current.requestPictureInPicture();
      else setCallError('Picture-in-picture is not supported by this browser.');
    } catch (err) { setCallError(err.message || 'Could not open picture-in-picture.'); }
  };

  const renderAttachment = (message, isMe) => {
    const media = parseChatMediaMessage(message.text);
    if (!media) return null;
    const url = mediaUrls[message.id];
    const common = 'mt-1 block max-w-full overflow-hidden rounded-xl';
    if (media.kind === 'image') return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={media.fileName || 'Photo'} className={common + ' max-h-80 object-cover'}/></a> : <span className="text-xs opacity-70">​</span>;
    if (media.kind === 'video') return url ? <video src={url} controls playsInline className={common + ' max-h-80 w-full'}/> : <span className="text-xs opacity-70">​</span>;
    if (media.kind === 'audio') return url ? <VoiceNote url={url} isMe={isMe} fileName={media.fileName}/> : <span className="text-xs opacity-70">​</span>;
    return <a href={url || '#'} onClick={event => { if (!url) event.preventDefault(); }} target="_blank" rel="noreferrer" download={media.fileName} className="flex items-center gap-2 rounded-xl bg-black/5 p-3 text-sm dark:bg-white/10">📄 <span className="max-w-48 truncate">{media.fileName || 'Document'}</span><span>↓</span></a>;
  };

  return (
    <main className="konnet-chat-page relative flex h-[100dvh] min-h-0 flex-col overflow-hidden">
      <header className="konnet-chat-header shrink-0">
        <button type="button" onClick={() => navigate('messages')} aria-label="Back to chats" className="konnet-chat-back">{icon(<path d="m15 18-6-6 6-6"/>)}</button>
        {other && <button type="button" onClick={() => navigate(`profile/${other.username}`)} className="konnet-chat-identity">
          <span className="konnet-chat-avatar"><Avatar user={other} size={52}/><PresenceDot userId={other.id}/></span>
          <span className="konnet-chat-identity-copy"><strong>{other.name}</strong><small>{online ? 'online' : 'offline'}</small></span>
        </button>}
        <div className="konnet-chat-menu-wrap">
          <button type="button" className="konnet-chat-menu-trigger" aria-label="Chat options" aria-haspopup="menu" aria-expanded={showChatMenu} onClick={() => setShowChatMenu(value => !value)}>
            {icon(<><circle cx="12" cy="5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/></>)}
          </button>
          {showChatMenu && <div className="konnet-chat-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => { setShowChatMenu(false); navigate(`profile/${other?.username}`); }}>Profile</button>
            <button type="button" role="menuitem" onClick={() => { setShowChatMenu(false); startCall('voice'); }}>Audio call</button>
            <button type="button" role="menuitem" onClick={() => { setShowChatMenu(false); startCall('video'); }}>Video call</button>
          </div>}
        </div>
      </header>

      <section ref={threadRef} onScroll={handleThreadScroll} className="konnet-chat-thread flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y px-4 py-5 scrollbar-hide" aria-label="Messages" style={{ WebkitOverflowScrolling: 'touch', overflowAnchor: 'auto' }}>
        {loading && <p className="py-8 text-center text-sm text-slate-400">​</p>}
        {error && <p role="alert" className="mb-3 text-center text-sm text-red-500">{error}</p>}
        {messages.map(msg => {
          const isMe = msg.fromId === currentUser?.id;
          const attachment = isChatMediaMessage(msg.text);
          return <div key={msg.id} className={`mb-3 flex ${isMe ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[84%] px-4 py-3 text-[14px] leading-5 shadow-sm ${isMe ? 'konnet-message-out' : 'konnet-message-in'}`}>
              {attachment ? renderAttachment(msg, isMe) : <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
              <p className={`mt-1 text-right text-[10px] ${isMe ? 'text-white/70' : 'text-slate-400'}`}>{formatTime(msg.timestamp)} {isMe && tick(msg)}</p>
            </div>
          </div>;
        })}
        <div ref={bottomRef}/>
      </section>
      {showLatestButton && <button type="button" onClick={scrollToLatest} className="absolute bottom-[calc(88px+var(--safe-bottom))] right-4 z-30 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-lg">↓ Latest messages</button>}

      <RequestBar conversationId={conversationId} onDeclined={() => navigate('messages')} />
      <footer className="konnet-chat-composer shrink-0">
        <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); send(); }}>
          <div className="relative">
            <button type="button" disabled={sending || loading} onClick={() => fileInputRef.current?.click()} className="konnet-chat-attach" aria-label="Attach a document, photo or video" title="Attach file">{icon(<><path d="m21.4 11.1-8.9 8.9a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></>)}</button>
            <input ref={fileInputRef} type="file" className="hidden" accept="image/*,video/mp4,video/webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" onChange={e => { const file=e.target.files?.[0]; if(file) sendFile(file); e.target.value=''; }}/>
          </div>
          <div className="konnet-chat-input-wrap flex min-w-0 flex-1 items-center gap-2">
            <input aria-label="Write a message" value={input} onChange={e => setInput(e.target.value)} placeholder="Write a message…" />
          </div>
          <button type="button" disabled={sending || loading} onClick={recording ? stopRecording : startRecording} className={`konnet-chat-attach ${recording ? 'is-recording' : ''}`} aria-label={recording ? 'Stop and send voice note' : 'Record voice note'} title={recording ? 'Stop and send' : 'Record voice note'}>{icon(<><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/></>)}</button>
          <button type="submit" disabled={!input.trim() || sending || loading} className="konnet-chat-send" aria-label="Send message">{icon(<path d="m22 2-7 20-4-9-9-4Z M22 2 11 13"/>)}</button>
        </form>
        {recording && <p className="mt-2 text-center text-xs font-semibold text-red-500">● Recording voice note — tap microphone to send</p>}
        {sending && <p className="mt-1 text-center text-xs text-slate-400">Sending attachment…</p>}
        {callError && <p role="alert" className="mt-2 text-center text-xs text-red-500">{callError}</p>}
      </footer>

      {call && <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />}
      {call && call.call_type === 'video' && <VideoCall
        person={other}
        incoming={call.callee_id === currentUser.id && call.status === 'ringing'}
        accepted={call.status === 'accepted'}
        status={callStatus}
        seconds={callSeconds}
        error={callError}
        localStream={localStream}
        remoteStream={remoteStream}
        remoteVideoRef={remoteVideoRef}
        remoteVideoReady={remoteVideoReady}
        remoteCameraOff={remoteCameraOff}
        remoteMuted={remoteMuted}
        muted={muted}
        cameraOff={cameraOff}
        soundOn={speakerOn}
        frontCamera={frontCamera}
        minimized={callMinimized}
        onAccept={acceptCall}
        onDecline={declineCall}
        onEnd={endCall}
        onMute={toggleMute}
        onCamera={toggleCamera}
        onSound={toggleSpeaker}
        onFlip={switchCamera}
        onMinimize={() => setCallMinimized(true)}
        onRestore={() => setCallMinimized(false)}
        onPictureInPicture={openVideoPictureInPicture}
      />}
      {call && call.call_type !== 'video' && <AudioCall
        person={other}
        incoming={call.callee_id === currentUser.id && call.status === 'ringing'}
        accepted={call.status === 'accepted'}
        status={callStatus} seconds={callSeconds} error={callError}
        muted={muted} soundOn={speakerOn} remoteMuted={remoteMuted} minimized={callMinimized}
        onAccept={acceptCall} onDecline={declineCall} onEnd={endCall} onMute={toggleMute} onSound={toggleSpeaker}
        onMinimize={() => setCallMinimized(true)} onRestore={() => setCallMinimized(false)}
      />}
      
    </main>
  );
}
