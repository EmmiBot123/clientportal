import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:permission_handler/permission_handler.dart';

import '../models/pcb_models.dart';
import '../services/pcb_service.dart';
import '../services/webrtc_service.dart';

/// Launches a 1-on-1 or Group Call selector bottom sheet from any dashboard.
Future<void> showTeamCallSheet({
  required BuildContext context,
  required AppUser currentUser,
  required List<AppUser> allUsers,
  PcbProject? project,
}) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _TeamCallSheet(
      currentUser: currentUser,
      allUsers: allUsers,
      project: project,
    ),
  );
}

class _TeamCallSheet extends StatefulWidget {
  final AppUser currentUser;
  final List<AppUser> allUsers;
  final PcbProject? project;

  const _TeamCallSheet({
    required this.currentUser,
    required this.allUsers,
    this.project,
  });

  @override
  State<_TeamCallSheet> createState() => _TeamCallSheetState();
}

class _TeamCallSheetState extends State<_TeamCallSheet> {
  bool _isGroup = false;
  String _search = '';
  String _callType = 'video';
  late final TextEditingController _titleCtrl;
  final Set<String> _selectedUids = {};

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController(
      text: widget.project != null
          ? '${widget.project!.title} Sync'
          : 'Aronlabz Engineering Sync',
    );
    if (widget.project != null) {
      if (widget.project!.clientId != widget.currentUser.uid) {
        _selectedUids.add(widget.project!.clientId);
      }
      if (widget.project!.assignedStaffId != null &&
          widget.project!.assignedStaffId != widget.currentUser.uid) {
        _selectedUids.add(widget.project!.assignedStaffId!);
      }
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final users = widget.allUsers
        .where((u) => u.uid != widget.currentUser.uid)
        .where((u) {
          final q = _search.trim().toLowerCase();
          if (q.isEmpty) return true;
          return u.name.toLowerCase().contains(q) ||
              u.role.toLowerCase().contains(q) ||
              u.email.toLowerCase().contains(q);
        })
        .toList();

    return DraggableScrollableSheet(
      initialChildSize: 0.78,
      maxChildSize: 0.94,
      minChildSize: 0.45,
      expand: false,
      builder: (_, scrollCtrl) => Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Call Directory & Group Calls',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 10),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('1-on-1 Call')),
                ButtonSegment(value: true, label: Text('Group Call')),
              ],
              selected: {_isGroup},
              onSelectionChanged: (s) => setState(() => _isGroup = s.first),
            ),
            const SizedBox(height: 10),
            TextField(
              decoration: const InputDecoration(
                prefixIcon: Icon(Icons.search),
                hintText: 'Search Admin, Staff, or Client...',
              ),
              onChanged: (v) => setState(() => _search = v),
            ),
            if (_isGroup) ...[
              const SizedBox(height: 10),
              TextField(
                controller: _titleCtrl,
                decoration: const InputDecoration(labelText: 'Group Call Title'),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  ChoiceChip(
                    label: const Text('Video'),
                    selected: _callType == 'video',
                    onSelected: (_) => setState(() => _callType = 'video'),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('Voice Only'),
                    selected: _callType == 'audio',
                    onSelected: (_) => setState(() => _callType = 'audio'),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 10),
            Expanded(
              child: ListView.builder(
                controller: scrollCtrl,
                itemCount: users.length,
                itemBuilder: (_, i) {
                  final u = users[i];
                  if (_isGroup) {
                    final checked = _selectedUids.contains(u.uid);
                    return CheckboxListTile(
                      value: checked,
                      onChanged: (v) {
                        setState(() {
                          if (v == true) {
                            _selectedUids.add(u.uid);
                          } else {
                            _selectedUids.remove(u.uid);
                          }
                        });
                      },
                      title: Text(u.name),
                      subtitle: Text('${u.role.toUpperCase()} • ${u.availability.replaceAll('_', ' ')}'),
                    );
                  }
                  return ListTile(
                    title: Text(u.name),
                    subtitle: Text('${u.role.toUpperCase()} • ${u.availability.replaceAll('_', ' ')}'),
                    trailing: Wrap(
                      spacing: 6,
                      children: [
                        IconButton(
                          tooltip: 'Voice Call',
                          icon: const Icon(Icons.call_outlined),
                          onPressed: () {
                            Navigator.pop(context);
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => DirectCallScreen(
                                  currentUser: widget.currentUser,
                                  calleeUid: u.uid,
                                  calleeName: u.name,
                                  projectId: widget.project?.id ?? 'general',
                                  projectTitle: widget.project?.title ??
                                      'Aronlabz Direct Call',
                                  callType: 'audio',
                                ),
                              ),
                            );
                          },
                        ),
                        IconButton(
                          tooltip: 'Video Call',
                          icon: const Icon(
                            Icons.videocam_outlined,
                            color: Color(0xFF059669),
                          ),
                          onPressed: () {
                            Navigator.pop(context);
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => DirectCallScreen(
                                  currentUser: widget.currentUser,
                                  calleeUid: u.uid,
                                  calleeName: u.name,
                                  projectId: widget.project?.id ?? 'general',
                                  projectTitle: widget.project?.title ??
                                      'Aronlabz Direct Call',
                                  callType: 'video',
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
            if (_isGroup)
              FilledButton.icon(
                onPressed: _selectedUids.isEmpty
                    ? null
                    : () {
                        Navigator.pop(context);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => GroupCallScreen(
                              currentUser: widget.currentUser,
                              allUsers: widget.allUsers,
                              projectId: widget.project?.id ?? 'general',
                              projectTitle: widget.project?.title ??
                                  'Team Engineering Room',
                              title: _titleCtrl.text,
                              callType: _callType,
                              invitedUids: _selectedUids.toList(),
                            ),
                          ),
                        );
                      },
                icon: const Icon(Icons.groups_outlined),
                label: Text('Start Group Call (${_selectedUids.length + 1})'),
              ),
          ],
        ),
      ),
    );
  }
}

/// Native 1-on-1 WebRTC Voice & Video Call screen (compatible with web CallModal).
class DirectCallScreen extends StatefulWidget {
  final AppUser currentUser;
  final String? incomingCallId;
  final CallSession? incomingSession;
  final String? calleeUid;
  final String? calleeName;
  final String projectId;
  final String projectTitle;
  final String callType; // 'video' | 'audio'

  const DirectCallScreen({
    super.key,
    required this.currentUser,
    this.incomingCallId,
    this.incomingSession,
    this.calleeUid,
    this.calleeName,
    required this.projectId,
    required this.projectTitle,
    required this.callType,
  });

  @override
  State<DirectCallScreen> createState() => _DirectCallScreenState();
}

class _DirectCallScreenState extends State<DirectCallScreen> {
  final _signaling = WebRtcSignalingService();
  final _pcbService = PcbService();
  final _localRenderer = RTCVideoRenderer();
  final _remoteRenderer = RTCVideoRenderer();
  final _chatCtrl = TextEditingController();

  RTCPeerConnection? _pc;
  MediaStream? _localStream;
  String? _callId;
  String _status = 'Connecting...';
  bool _micMuted = false;
  bool _camEnabled = false;
  bool _speakerOn = true;
  bool _showChat = false;
  int _elapsedSec = 0;

  StreamSubscription<CallSession?>? _sessionSub;
  StreamSubscription<List<Map<String, dynamic>>>? _iceSub;
  Timer? _timer;
  bool _remoteSet = false;
  final List<RTCIceCandidate> _pendingIce = [];
  final Set<String> _seenIce = {};

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    await _localRenderer.initialize();
    await _remoteRenderer.initialize();

    await [
      Permission.microphone,
      if (widget.callType == 'video') Permission.camera,
    ].request();

    try {
      final stream = await navigator.mediaDevices.getUserMedia({
        'audio': true,
        'video': widget.callType == 'video'
            ? {'facingMode': 'user'}
            : false,
      });
      _localStream = stream;
      _localRenderer.srcObject = stream;
      _camEnabled = widget.callType == 'video';
      await Helper.setSpeakerphoneOn(_speakerOn);

      final pc = await createPeerConnection(WebRtcSignalingService.rtcConfig);
      _pc = pc;
      for (final track in stream.getTracks()) {
        await pc.addTrack(track, stream);
      }

      pc.onTrack = (event) {
        if (event.streams.isNotEmpty) {
          _remoteRenderer.srcObject = event.streams.first;
          if (mounted) setState(() {});
        }
      };

      pc.onConnectionState = (state) {
        if (!mounted) return;
        if (state == RTCPeerConnectionState.RTCPeerConnectionStateConnected) {
          setState(() => _status = 'Connected');
          _startTimer();
          void Function()? noop;
          noop = () {};
          noop();
          _pcbService
              .updateUserAvailability(widget.currentUser.uid, 'in_call')
              .catchError((_) {});
        }
      };

      if (widget.incomingCallId != null && widget.incomingSession != null) {
        await _joinIncoming(pc, widget.incomingCallId!, widget.incomingSession!);
      } else if (widget.calleeUid != null) {
        await _startOutgoing(pc);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _status = 'Error: $e');
      }
    }
  }

  void _startTimer() {
    _timer ??= Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _elapsedSec++);
    });
  }

  Future<void> _startOutgoing(RTCPeerConnection pc) async {
    final buffered = <RTCIceCandidate>[];
    String? createdId;
    pc.onIceCandidate = (c) {
      final payload = {
        'candidate': c.candidate ?? '',
        'sdpMid': c.sdpMid,
        'sdpMLineIndex': c.sdpMLineIndex,
      };
      if (createdId != null) {
        _signaling.addIceCandidate(createdId, 'caller', payload);
      } else {
        buffered.add(c);
      }
    };

    final offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    createdId = await _signaling.createCallSession(
      projectId: widget.projectId,
      projectTitle: widget.projectTitle,
      caller: widget.currentUser,
      calleeUid: widget.calleeUid!,
      calleeName: widget.calleeName ?? 'Participant',
      callType: widget.callType,
      offer: {'type': 'offer', 'sdp': offer.sdp ?? ''},
    );
    _callId = createdId;
    if (mounted) setState(() => _status = 'Ringing...');

    for (final c in buffered) {
      await _signaling.addIceCandidate(createdId, 'caller', {
        'candidate': c.candidate ?? '',
        'sdpMid': c.sdpMid,
        'sdpMLineIndex': c.sdpMLineIndex,
      });
    }

    _sessionSub = _signaling.streamCallSession(createdId).listen((s) async {
      if (s == null) return;
      if (s.status == 'ended' || s.status == 'declined') {
        if (mounted) Navigator.of(context).pop();
        return;
      }
      if (!_remoteSet && s.answer != null) {
        _remoteSet = true;
        await pc.setRemoteDescription(
          RTCSessionDescription(
            s.answer!['sdp'] as String?,
            s.answer!['type'] as String?,
          ),
        );
        for (final c in _pendingIce) {
          await pc.addCandidate(c);
        }
        _pendingIce.clear();
        if (mounted) setState(() => _status = 'Connected');
        _startTimer();
      }
    });

    _iceSub = _signaling.streamIceCandidates(createdId, 'callee').listen((list) async {
      for (final c in list) {
        final key = '${c['candidate']}|${c['sdpMid']}';
        if (_seenIce.contains(key)) continue;
        _seenIce.add(key);
        final cand = RTCIceCandidate(
          c['candidate'] as String?,
          c['sdpMid'] as String?,
          (c['sdpMLineIndex'] as num?)?.toInt(),
        );
        if (_remoteSet) {
          await pc.addCandidate(cand);
        } else {
          _pendingIce.add(cand);
        }
      }
    });
  }

  Future<void> _joinIncoming(
    RTCPeerConnection pc,
    String callId,
    CallSession session,
  ) async {
    _callId = callId;
    pc.onIceCandidate = (c) {
      _signaling.addIceCandidate(callId, 'callee', {
        'candidate': c.candidate ?? '',
        'sdpMid': c.sdpMid,
        'sdpMLineIndex': c.sdpMLineIndex,
      });
    };

    if (session.offer != null) {
      await pc.setRemoteDescription(
        RTCSessionDescription(
          session.offer!['sdp'] as String?,
          session.offer!['type'] as String?,
        ),
      );
      _remoteSet = true;
    }

    final answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await _signaling.answerCallSession(callId, {
      'type': 'answer',
      'sdp': answer.sdp ?? '',
    });

    if (mounted) setState(() => _status = 'Connected');
    _startTimer();

    _sessionSub = _signaling.streamCallSession(callId).listen((s) {
      if (s != null && (s.status == 'ended' || s.status == 'declined')) {
        if (mounted) Navigator.of(context).pop();
      }
    });

    _iceSub = _signaling.streamIceCandidates(callId, 'caller').listen((list) async {
      for (final c in list) {
        final key = '${c['candidate']}|${c['sdpMid']}';
        if (_seenIce.contains(key)) continue;
        _seenIce.add(key);
        await pc.addCandidate(
          RTCIceCandidate(
            c['candidate'] as String?,
            c['sdpMid'] as String?,
            (c['sdpMLineIndex'] as num?)?.toInt(),
          ),
        );
      }
    });
  }

  Future<void> _endCall() async {
    if (_callId != null) {
      await _signaling.endCallSession(_callId!, durationSec: _elapsedSec);
    }
    if (mounted) Navigator.of(context).pop();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _sessionSub?.cancel();
    _iceSub?.cancel();
    _localStream?.getTracks().forEach((t) => t.stop());
    _pc?.close();
    _localRenderer.dispose();
    _remoteRenderer.dispose();
    _chatCtrl.dispose();
    _pcbService
        .updateUserAvailability(widget.currentUser.uid, 'available')
        .catchError((_) {});
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final peerName = widget.incomingSession?.callerName ?? widget.calleeName ?? 'Call';
    final mm = (_elapsedSec ~/ 60).toString().padLeft(2, '0');
    final ss = (_elapsedSec % 60).toString().padLeft(2, '0');

    return Scaffold(
      backgroundColor: const Color(0xFF09090B),
      appBar: AppBar(
        backgroundColor: const Color(0xFF111113),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(peerName, style: const TextStyle(fontSize: 16)),
            Text(
              '$_status • $mm:$ss',
              style: const TextStyle(fontSize: 12, color: Color(0xFFA1A1AA)),
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: Stack(
              children: [
                Positioned.fill(
                  child: widget.callType == 'video'
                      ? RTCVideoView(_remoteRenderer, objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain)
                      : Center(
                          child: CircleAvatar(
                            radius: 44,
                            backgroundColor: const Color(0xFF059669),
                            child: Text(
                              peerName.substring(0, 1).toUpperCase(),
                              style: const TextStyle(
                                fontSize: 32,
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ),
                ),
                if (widget.callType == 'video' && _camEnabled)
                  Positioned(
                    right: 12,
                    bottom: 12,
                    width: 110,
                    height: 150,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: RTCVideoView(_localRenderer, mirror: true),
                    ),
                  ),
              ],
            ),
          ),
          if (_showChat && _callId != null)
            _InCallChatBox(
              scope: 'calls',
              sessionId: _callId!,
              currentUser: widget.currentUser,
              signaling: _signaling,
            ),
          SafeArea(
            top: false,
            child: Container(
              color: const Color(0xFF111113),
              padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  IconButton.filledTonal(
                    onPressed: () {
                      setState(() => _micMuted = !_micMuted);
                      _localStream?.getAudioTracks().forEach((t) {
                        t.enabled = !_micMuted;
                      });
                    },
                    icon: Icon(_micMuted ? Icons.mic_off : Icons.mic),
                  ),
                  IconButton.filledTonal(
                    onPressed: () async {
                      setState(() => _speakerOn = !_speakerOn);
                      await Helper.setSpeakerphoneOn(_speakerOn);
                    },
                    icon: Icon(_speakerOn ? Icons.volume_up : Icons.hearing),
                  ),
                  IconButton.filledTonal(
                    onPressed: () => setState(() => _showChat = !_showChat),
                    icon: const Icon(Icons.chat_bubble_outline),
                  ),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Colors.red),
                    onPressed: _endCall,
                    icon: const Icon(Icons.call_end, color: Colors.white),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Multi-party P2P Mesh Group Call screen (compatible with web GroupCallModal).
class GroupCallScreen extends StatefulWidget {
  final AppUser currentUser;
  final List<AppUser> allUsers;
  final String? existingRoomId;
  final String projectId;
  final String projectTitle;
  final String title;
  final String callType;
  final List<String> invitedUids;

  const GroupCallScreen({
    super.key,
    required this.currentUser,
    required this.allUsers,
    this.existingRoomId,
    required this.projectId,
    required this.projectTitle,
    required this.title,
    required this.callType,
    required this.invitedUids,
  });

  @override
  State<GroupCallScreen> createState() => _GroupCallScreenState();
}

class _GroupCallScreenState extends State<GroupCallScreen> {
  final _signaling = WebRtcSignalingService();
  final _localRenderer = RTCVideoRenderer();
  final Map<String, RTCPeerConnection> _pcs = {};
  final Map<String, RTCVideoRenderer> _remoteRenderers = {};
  final Set<String> _seenSignals = {};
  MediaStream? _localStream;
  String? _roomId;
  GroupCallRoom? _room;
  bool _micMuted = false;
  bool _showChat = false;

  StreamSubscription<GroupCallRoom?>? _roomSub;
  StreamSubscription? _sigSub;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    await _localRenderer.initialize();
    await [
      Permission.microphone,
      if (widget.callType == 'video') Permission.camera,
    ].request();

    final stream = await navigator.mediaDevices.getUserMedia({
      'audio': true,
      'video': widget.callType == 'video' ? {'facingMode': 'user'} : false,
    });
    _localStream = stream;
    _localRenderer.srcObject = stream;
    await Helper.setSpeakerphoneOn(true);

    if (widget.existingRoomId != null) {
      _roomId = widget.existingRoomId;
      await _signaling.joinGroupCallRoom(
        _roomId!,
        widget.currentUser,
        widget.callType,
      );
    } else {
      _roomId = await _signaling.createGroupCallRoom(
        projectId: widget.projectId,
        projectTitle: widget.projectTitle,
        title: widget.title,
        callType: widget.callType,
        host: widget.currentUser,
        invitedUids: widget.invitedUids,
      );
    }

    _roomSub = _signaling.streamGroupCallRoom(_roomId!).listen((room) async {
      if (room == null || room.status == 'ended') {
        if (mounted) Navigator.of(context).pop();
        return;
      }
      if (mounted) setState(() => _room = room);

      final peers = room.activeUids
          .where((u) => u != widget.currentUser.uid)
          .toList();
      for (final peerUid in peers) {
        if (!_pcs.containsKey(peerUid)) {
          final pc = await _getOrCreatePeer(peerUid);
          if (widget.currentUser.uid.compareTo(peerUid) < 0) {
            final offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await _signaling.sendGroupSignal(_roomId!, {
              'fromUid': widget.currentUser.uid,
              'fromName': widget.currentUser.name,
              'fromRole': widget.currentUser.role,
              'toUid': peerUid,
              'kind': 'offer',
              'sdp': {'type': 'offer', 'sdp': offer.sdp ?? ''},
            });
          }
        }
      }
    });

    _sigSub = _signaling
        .streamGroupSignals(_roomId!, widget.currentUser.uid)
        .listen((docs) async {
      for (final doc in docs) {
        if (_seenSignals.contains(doc.id)) continue;
        _seenSignals.add(doc.id);
        final data = doc.data();
        final fromUid = data['fromUid'] as String? ?? '';
        final kind = data['kind'] as String? ?? '';
        final pc = await _getOrCreatePeer(fromUid);

        if (kind == 'offer' && data['sdp'] is Map<String, dynamic>) {
          final sdp = data['sdp'] as Map<String, dynamic>;
          await pc.setRemoteDescription(
            RTCSessionDescription(sdp['sdp'] as String?, 'offer'),
          );
          final ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          await _signaling.sendGroupSignal(_roomId!, {
            'fromUid': widget.currentUser.uid,
            'fromName': widget.currentUser.name,
            'fromRole': widget.currentUser.role,
            'toUid': fromUid,
            'kind': 'answer',
            'sdp': {'type': 'answer', 'sdp': ans.sdp ?? ''},
          });
        } else if (kind == 'answer' && data['sdp'] is Map<String, dynamic>) {
          final sdp = data['sdp'] as Map<String, dynamic>;
          await pc.setRemoteDescription(
            RTCSessionDescription(sdp['sdp'] as String?, 'answer'),
          );
        } else if (kind == 'ice' && data['candidate'] is Map<String, dynamic>) {
          final c = data['candidate'] as Map<String, dynamic>;
          await pc.addCandidate(
            RTCIceCandidate(
              c['candidate'] as String?,
              c['sdpMid'] as String?,
              (c['sdpMLineIndex'] as num?)?.toInt(),
            ),
          );
        }
      }
    });
  }

  Future<RTCPeerConnection> _getOrCreatePeer(String peerUid) async {
    if (_pcs.containsKey(peerUid)) return _pcs[peerUid]!;
    final pc = await createPeerConnection(WebRtcSignalingService.rtcConfig);
    _pcs[peerUid] = pc;
    final renderer = RTCVideoRenderer();
    await renderer.initialize();
    _remoteRenderers[peerUid] = renderer;

    if (_localStream != null) {
      for (final t in _localStream!.getTracks()) {
        await pc.addTrack(t, _localStream!);
      }
    }

    pc.onTrack = (event) {
      if (event.streams.isNotEmpty) {
        renderer.srcObject = event.streams.first;
        if (mounted) setState(() {});
      }
    };

    pc.onIceCandidate = (c) {
      if (_roomId != null) {
        _signaling.sendGroupSignal(_roomId!, {
          'fromUid': widget.currentUser.uid,
          'fromName': widget.currentUser.name,
          'fromRole': widget.currentUser.role,
          'toUid': peerUid,
          'kind': 'ice',
          'candidate': {
            'candidate': c.candidate ?? '',
            'sdpMid': c.sdpMid,
            'sdpMLineIndex': c.sdpMLineIndex,
          },
        });
      }
    };

    return pc;
  }

  Future<void> _leave() async {
    if (_roomId != null) {
      await _signaling.leaveGroupCallRoom(_roomId!, widget.currentUser.uid);
    }
    if (mounted) Navigator.of(context).pop();
  }

  @override
  void dispose() {
    _roomSub?.cancel();
    _sigSub?.cancel();
    _localStream?.getTracks().forEach((t) => t.stop());
    for (final pc in _pcs.values) {
      pc.close();
    }
    for (final r in _remoteRenderers.values) {
      r.dispose();
    }
    _localRenderer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final peers = _room?.activeUids
            .where((u) => u != widget.currentUser.uid)
            .toList() ??
        const [];

    return Scaffold(
      backgroundColor: const Color(0xFF09090B),
      appBar: AppBar(
        backgroundColor: const Color(0xFF111113),
        foregroundColor: Colors.white,
        title: Text(_room?.title ?? widget.title),
      ),
      body: Column(
        children: [
          Expanded(
            child: GridView.count(
              crossAxisCount: peers.length <= 1 ? 1 : 2,
              padding: const EdgeInsets.all(10),
              mainAxisSpacing: 8,
              crossAxisSpacing: 8,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    color: const Color(0xFF18181B),
                    child: RTCVideoView(_localRenderer, mirror: true),
                  ),
                ),
                for (final uid in peers)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: Container(
                      color: const Color(0xFF18181B),
                      child: _remoteRenderers[uid] != null
                          ? RTCVideoView(_remoteRenderers[uid]!)
                          : Center(
                              child: Text(
                                uid,
                                style: const TextStyle(color: Colors.white),
                              ),
                            ),
                    ),
                  ),
              ],
            ),
          ),
          if (_showChat && _roomId != null)
            _InCallChatBox(
              scope: 'groupCalls',
              sessionId: _roomId!,
              currentUser: widget.currentUser,
              signaling: _signaling,
            ),
          SafeArea(
            top: false,
            child: Container(
              color: const Color(0xFF111113),
              padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  IconButton.filledTonal(
                    onPressed: () {
                      setState(() => _micMuted = !_micMuted);
                      _localStream?.getAudioTracks().forEach((t) {
                        t.enabled = !_micMuted;
                      });
                    },
                    icon: Icon(_micMuted ? Icons.mic_off : Icons.mic),
                  ),
                  IconButton.filledTonal(
                    onPressed: () => setState(() => _showChat = !_showChat),
                    icon: const Icon(Icons.chat_bubble_outline),
                  ),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Colors.red),
                    onPressed: _leave,
                    icon: const Icon(Icons.call_end, color: Colors.white),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _InCallChatBox extends StatefulWidget {
  final String scope;
  final String sessionId;
  final AppUser currentUser;
  final WebRtcSignalingService signaling;

  const _InCallChatBox({
    required this.scope,
    required this.sessionId,
    required this.currentUser,
    required this.signaling,
  });

  @override
  State<_InCallChatBox> createState() => _InCallChatBoxState();
}

class _InCallChatBoxState extends State<_InCallChatBox> {
  final _ctrl = TextEditingController();

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 200,
      color: Colors.white,
      child: Column(
        children: [
          Expanded(
            child: StreamBuilder<List<InCallChatMessage>>(
              stream: widget.signaling.streamInCallMessages(
                widget.scope,
                widget.sessionId,
              ),
              builder: (_, snap) {
                final msgs = snap.data ?? const [];
                return ListView.builder(
                  padding: const EdgeInsets.all(8),
                  itemCount: msgs.length,
                  itemBuilder: (_, i) {
                    final m = msgs[i];
                    return Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Text(
                        '${m.senderName}: ${m.text}',
                        style: const TextStyle(fontSize: 12),
                      ),
                    );
                  },
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(6),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    decoration: const InputDecoration(
                      hintText: 'Message during call...',
                      isDense: true,
                    ),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.send, color: Color(0xFF059669)),
                  onPressed: () {
                    final text = _ctrl.text;
                    _ctrl.clear();
                    widget.signaling.sendInCallMessage(
                      scope: widget.scope,
                      sessionId: widget.sessionId,
                      sender: widget.currentUser,
                      text: text,
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
