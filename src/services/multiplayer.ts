import { AvatarConfig, ChatMessage, PlayerNetState } from '../types';

export interface MultiplayerCallbacks {
  onConnectionChange: (connected: boolean, roomId: string, myId: string) => void;
  onPeersChange: (peers: PlayerNetState[]) => void;
  onChatHistory: (messages: ChatMessage[]) => void;
  onChatMessage: (message: ChatMessage) => void;
  onVoiceStateChange: (state: {
    micEnabled: boolean;
    micError: string | null;
    isSpeaking: boolean;
    spatialAudio: boolean;
  }) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class CampusMultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;

  public myId = `kuet-${Math.random().toString(36).slice(2, 10)}`;
  public roomId = 'kuet-main';
  private localState: PlayerNetState;
  private peers = new Map<string, PlayerNetState>();
  private callbacks: MultiplayerCallbacks;

  // Voice Chat (WebRTC Mesh + Web Audio Spatial Attenuation)
  private localStream: MediaStream | null = null;
  private peerConns = new Map<string, RTCPeerConnection>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private remoteGainNodes = new Map<string, GainNode>();
  private voiceAudioCtx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micCheckInterval: number | null = null;
  private micEnabled = false;
  private micError: string | null = null;
  private isSpeaking = false;
  private spatialAudio = true;

  private lastSendAt = 0;

  constructor(initialAvatar: AvatarConfig, callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    this.localState = {
      id: this.myId,
      roomId: this.roomId,
      x: 6,
      y: 0,
      z: 38,
      yaw: -Math.PI * 0.72,
      speed: 0,
      isGrounded: true,
      isSprinting: false,
      isSpeaking: false,
      voiceMuted: true,
      avatar: { ...initialAvatar },
      completedQuests: 0,
      gearsCollected: 0,
    };
  }

  public connect(roomId = 'kuet-main') {
    this.roomId = roomId.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 28) || 'kuet-main';
    this.localState.roomId = this.roomId;
    this.closeSocketOnly();
    this.closeAllRtc();
    this.peers.clear();
    this.emitPeers();

    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId: this.roomId,
            playerId: this.myId,
            state: this.localState,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          this.handleMessage(msg);
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange(false, this.roomId, this.myId);
        if (!this.destroyed) {
          if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => this.connect(this.roomId), 2500);
        }
      };

      ws.onerror = () => {
        // handled cleanly by onclose reconnect
      };
    } catch {
      this.callbacks.onConnectionChange(false, this.roomId, this.myId);
    }
  }

  private handleMessage(msg: Record<string, unknown>) {
    const type = String(msg.type || '');

    if (type === 'init') {
      this.myId = String(msg.playerId || this.myId);
      this.roomId = String(msg.roomId || this.roomId);
      this.peers.clear();
      const list = (msg.players as PlayerNetState[]) || [];
      for (const p of list) {
        if (p.id !== this.myId) {
          this.peers.set(p.id, p);
        }
      }
      this.callbacks.onConnectionChange(true, this.roomId, this.myId);
      this.callbacks.onChatHistory((msg.chatHistory as ChatMessage[]) || []);
      this.emitPeers();

      // Initiate WebRTC offers if our mic is already active
      if (this.localStream) {
        for (const pid of this.peers.keys()) {
          if (this.myId < pid) {
            this.createPeerOffer(pid);
          }
        }
      }
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as PlayerNetState;
      if (!p || p.id === this.myId) return;
      if (!this.peers.has(p.id)) {
        this.peers.set(p.id, p);
        this.emitPeers();
      }
      if (this.localStream && this.myId < p.id) {
        this.createPeerOffer(p.id);
      }
      return;
    }

    if (type === 'player:left') {
      const pid = String(msg.playerId || '');
      this.peers.delete(pid);
      this.closeRtcPeer(pid);
      this.emitPeers();
      return;
    }

    if (type === 'player:moved') {
      const pid = String(msg.playerId || '');
      const peer = this.peers.get(pid);
      if (!peer) return;
      peer.x = Number(msg.x ?? peer.x);
      peer.y = Number(msg.y ?? peer.y);
      peer.z = Number(msg.z ?? peer.z);
      peer.yaw = Number(msg.yaw ?? peer.yaw);
      peer.speed = Number(msg.speed ?? peer.speed);
      peer.isGrounded = Boolean(msg.isGrounded ?? peer.isGrounded);
      peer.isSprinting = Boolean(msg.isSprinting ?? peer.isSprinting);
      peer.isSpeaking = Boolean(msg.isSpeaking ?? peer.isSpeaking);
      peer.voiceMuted = Boolean(msg.voiceMuted ?? peer.voiceMuted);
      this.updateSpatialGain(pid);
      this.emitPeers();
      return;
    }

    if (type === 'player:avatar') {
      const pid = String(msg.playerId || '');
      const peer = this.peers.get(pid);
      if (peer && msg.avatar) {
        peer.avatar = msg.avatar as AvatarConfig;
        this.emitPeers();
      }
      return;
    }

    if (type === 'player:voice') {
      const pid = String(msg.playerId || '');
      const peer = this.peers.get(pid);
      if (peer) {
        peer.isSpeaking = Boolean(msg.isSpeaking);
        peer.voiceMuted = Boolean(msg.voiceMuted);
        this.emitPeers();
      }
      return;
    }

    if (type === 'player:progress') {
      const pid = String(msg.playerId || '');
      const peer = this.peers.get(pid);
      if (peer) {
        peer.completedQuests = Number(msg.completedQuests ?? peer.completedQuests);
        peer.gearsCollected = Number(msg.gearsCollected ?? peer.gearsCollected);
        this.emitPeers();
      }
      return;
    }

    if (type === 'chat:new' && msg.message) {
      this.callbacks.onChatMessage(msg.message as ChatMessage);
      return;
    }

    if (type === 'rtc:offer') {
      this.handleRtcOffer(String(msg.fromId || ''), msg.payload as RTCSessionDescriptionInit);
      return;
    }
    if (type === 'rtc:answer') {
      this.handleRtcAnswer(String(msg.fromId || ''), msg.payload as RTCSessionDescriptionInit);
      return;
    }
    if (type === 'rtc:ice') {
      this.handleRtcIce(String(msg.fromId || ''), msg.payload as RTCIceCandidateInit);
      return;
    }
  }

  public sendMove(
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    isGrounded: boolean,
    isSprinting: boolean
  ) {
    this.localState.x = x;
    this.localState.y = y;
    this.localState.z = z;
    this.localState.yaw = yaw;
    this.localState.speed = speed;
    this.localState.isGrounded = isGrounded;
    this.localState.isSprinting = isSprinting;

    // Update spatial volume for all active voice peers
    for (const pid of this.remoteGainNodes.keys()) {
      this.updateSpatialGain(pid);
    }

    const now = performance.now();
    if (now - this.lastSendAt < 75) return;
    this.lastSendAt = now;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'move',
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          z: Number(z.toFixed(2)),
          yaw: Number(yaw.toFixed(3)),
          speed: Number(speed.toFixed(2)),
          isGrounded,
          isSprinting,
          isSpeaking: this.isSpeaking,
          voiceMuted: !this.micEnabled,
        })
      );
    }
  }

  public updateAvatar(avatar: AvatarConfig) {
    this.localState.avatar = { ...avatar };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'avatar:update', avatar }));
    }
  }

  public sendChat(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat:send', text: trimmed }));
    }
  }

  public notifyQuestCompleted(questTitle: string, completedQuests: number, gearsCollected: number) {
    this.localState.completedQuests = completedQuests;
    this.localState.gearsCollected = gearsCollected;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'quest:completed',
          questTitle,
          completedQuests,
          gearsCollected,
        })
      );
    }
  }

  public getPeersSnapshot(): PlayerNetState[] {
    return Array.from(this.peers.values());
  }

  private emitPeers() {
    this.callbacks.onPeersChange(Array.from(this.peers.values()));
  }

  // --- VOICE CHAT ---
  public setSpatialAudio(enabled: boolean) {
    this.spatialAudio = enabled;
    for (const pid of this.remoteGainNodes.keys()) {
      this.updateSpatialGain(pid);
    }
    this.emitVoiceState();
  }

  public async toggleMicrophone(): Promise<void> {
    if (this.micEnabled) {
      this.micEnabled = false;
      this.isSpeaking = false;
      if (this.localStream) {
        this.localStream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      this.sendVoiceStatus();
      this.emitVoiceState();
      return;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone unavailable in this browser context.');
      }
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        this.setupMicAnalyser(this.localStream);
      } else {
        this.localStream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      this.micEnabled = true;
      this.micError = null;
      this.sendVoiceStatus();
      this.emitVoiceState();

      // Connect WebRTC audio peers currently in room
      for (const pid of this.peers.keys()) {
        if (!this.peerConns.has(pid)) {
          this.createPeerOffer(pid);
        }
      }
    } catch {
      this.micEnabled = false;
      this.micError = 'Mic permission denied or unavailable';
      this.emitVoiceState();
    }
  }

  private setupMicAnalyser(stream: MediaStream) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.voiceAudioCtx) this.voiceAudioCtx = new AC();
    if (this.voiceAudioCtx.state === 'suspended') this.voiceAudioCtx.resume().catch(() => {});

    const src = this.voiceAudioCtx.createMediaStreamSource(stream);
    const analyser = this.voiceAudioCtx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    this.micAnalyser = analyser;

    const data = new Uint8Array(analyser.frequencyBinCount);
    if (this.micCheckInterval) window.clearInterval(this.micCheckInterval);
    this.micCheckInterval = window.setInterval(() => {
      if (!this.micEnabled || !this.micAnalyser) {
        if (this.isSpeaking) {
          this.isSpeaking = false;
          this.sendVoiceStatus();
          this.emitVoiceState();
        }
        return;
      }
      this.micAnalyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length;
      const nowSpeaking = avg > 18;
      if (nowSpeaking !== this.isSpeaking) {
        this.isSpeaking = nowSpeaking;
        this.sendVoiceStatus();
        this.emitVoiceState();
      }
    }, 120);
  }

  private sendVoiceStatus() {
    this.localState.isSpeaking = this.isSpeaking;
    this.localState.voiceMuted = !this.micEnabled;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'voice:status',
          isSpeaking: this.isSpeaking,
          voiceMuted: !this.micEnabled,
        })
      );
    }
  }

  private emitVoiceState() {
    this.callbacks.onVoiceStateChange({
      micEnabled: this.micEnabled,
      micError: this.micError,
      isSpeaking: this.isSpeaking,
      spatialAudio: this.spatialAudio,
    });
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    this.closeRtcPeer(peerId);
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peerConns.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:ice',
            targetId: peerId,
            payload: ev.candidate,
          })
        );
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      let audio = this.remoteAudioEls.get(peerId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        this.remoteAudioEls.set(peerId, audio);
      }
      audio.srcObject = stream;
      audio.play().catch(() => {});

      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AC) {
          if (!this.voiceAudioCtx) this.voiceAudioCtx = new AC();
          const source = this.voiceAudioCtx.createMediaStreamSource(stream);
          const gain = this.voiceAudioCtx.createGain();
          source.connect(gain);
          gain.connect(this.voiceAudioCtx.destination);
          this.remoteGainNodes.set(peerId, gain);
          audio.muted = true; // route exclusively through Web Audio GainNode
          this.updateSpatialGain(peerId);
        }
      } catch {
        // Fallback: play HTML audio directly
      }
    };

    return pc;
  }

  private async createPeerOffer(peerId: string) {
    try {
      const pc = this.createPeerConnection(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:offer',
            targetId: peerId,
            payload: offer,
          })
        );
      }
    } catch {
      // ignore failed negotiation
    }
  }

  private async handleRtcOffer(fromId: string, offer: RTCSessionDescriptionInit) {
    if (!fromId || !offer) return;
    try {
      const pc = this.createPeerConnection(fromId);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:answer',
            targetId: fromId,
            payload: answer,
          })
        );
      }
    } catch {
      // ignore
    }
  }

  private async handleRtcAnswer(fromId: string, answer: RTCSessionDescriptionInit) {
    const pc = this.peerConns.get(fromId);
    if (!pc || !answer) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    } catch {
      // ignore
    }
  }

  private async handleRtcIce(fromId: string, candidate: RTCIceCandidateInit) {
    const pc = this.peerConns.get(fromId);
    if (!pc || !candidate) return;
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore
    }
  }

  private updateSpatialGain(peerId: string) {
    const gain = this.remoteGainNodes.get(peerId);
    const peer = this.peers.get(peerId);
    if (!gain || !peer) return;
    if (!this.spatialAudio) {
      gain.gain.value = 1.0;
      return;
    }
    const dist = Math.hypot(peer.x - this.localState.x, peer.z - this.localState.z);
    const vol = dist <= 12 ? 1 : dist >= 75 ? 0.08 : 1 - ((dist - 12) / 63) * 0.92;
    gain.gain.value = Math.max(0.05, Math.min(1, vol));
  }

  private closeRtcPeer(peerId: string) {
    const pc = this.peerConns.get(peerId);
    if (pc) {
      pc.close();
      this.peerConns.delete(peerId);
    }
    const audio = this.remoteAudioEls.get(peerId);
    if (audio) {
      audio.srcObject = null;
      this.remoteAudioEls.delete(peerId);
    }
    const gain = this.remoteGainNodes.get(peerId);
    if (gain) {
      gain.disconnect();
      this.remoteGainNodes.delete(peerId);
    }
  }

  private closeAllRtc() {
    for (const pid of Array.from(this.peerConns.keys())) {
      this.closeRtcPeer(pid);
    }
  }

  private closeSocketOnly() {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }

  public destroy() {
    this.destroyed = true;
    this.closeSocketOnly();
    this.closeAllRtc();
    if (this.micCheckInterval) window.clearInterval(this.micCheckInterval);
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.voiceAudioCtx) {
      this.voiceAudioCtx.close().catch(() => {});
      this.voiceAudioCtx = null;
    }
  }
}
