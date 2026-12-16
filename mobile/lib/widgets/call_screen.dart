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
  List<PcbProject>? clientProjects,
}) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: const Color(0xFFF2F4F7),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) => _TeamCallSheet(
      currentUser: currentUser,
      allUsers: allUsers,
      project: project,
      clientProjects: clientProjects,
    ),
  );
}

class _TeamCallSheet extends StatefulWidget {
  final AppUser currentUser;
  final List<AppUser> allUsers;
  final PcbProject? project;
  final List<PcbProject>? clientProjects;

  const _TeamCallSheet({
    required this.currentUser,
    required this.allUsers,
    this.project,
    this.clientProjects,
  });

  @override
  State<_TeamCallSheet> createState() => _TeamCallSheetState();
}

class _TeamCallSheetState extends State<_TeamCallSheet> {
  final _pcb = PcbService();
  bool _isGroup = false;
  String _search = '';
  String _roleSegment = 'team';
  String _callType = 'video';
  late final TextEditingController _titleCtrl;
  final Set<String> _selectedUids = {};

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController(
      text: widget.project != null
          ? '${widget.project!.title} Sync'
          : 'TraceSync Engineering Sync',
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

  List<AppUser> _filterCallableUsers(List<PcbProject> clientProjects) {
    final isClient = widget.currentUser.role == 'client';
    final allowedStaffIds = <String>{
      if (widget.project?.assignedStaffId != null)
        widget.project!.assignedStaffId!,
      if (widget.project == null)
        for (final p in clientProjects)
          if (p.assignedStaffId != null) p.assignedStaffId!,
    };

    final q = _search.trim().toLowerCase();
    final list = widget.allUsers.where((u) {
      if (u.uid == widget.currentUser.uid) return false;
      if (widget.project != null) {
        final p = widget.project!;
        final isProjectParticipant = u.role == 'admin' ||
            (p.assignedStaffId != null && u.uid == p.assignedStaffId) ||
            u.uid == p.clientId;
        if (!isProjectParticipant) return false;
      } else if (isClient) {
        final isAllowed =
            u.role == 'admin' || allowedStaffIds.contains(u.uid);
        if (!isAllowed) return false;
      }
      if (q.isEmpty) return true;
      return u.name.toLowerCase().contains(q) ||
          u.role.toLowerCase().contains(q) ||
          u.email.toLowerCase().contains(q);
    }).toList();

    list.sort((a, b) {
      const order = {'admin': 0, 'staff': 1, 'client': 2};
      final ra = order[a.role] ?? 3;
      final rb = order[b.role] ?? 3;
      if (ra != rb) return ra.compareTo(rb);
      return a.name.compareTo(b.name);
    });
    return list;
  }

  @override
  Widget build(BuildContext context) {
    final isClient = widget.currentUser.role == 'client';
    final needsClientStream =
        isClient && widget.project == null && widget.clientProjects == null;

    if (!needsClientStream) {
      return _buildSheetBody(widget.clientProjects ?? const []);
    }

    return StreamBuilder<List<PcbProject>>(
      stream: _pcb.streamProjectsForUser(widget.currentUser),
      builder: (_, snap) => _buildSheetBody(snap.data ?? const []),
    );
  }

  Widget _buildSheetBody(List<PcbProject> clientProjects) {
    final allCallable = _filterCallableUsers(clientProjects);
    final isClient = widget.currentUser.role == 'client';
    final teamUsers = allCallable
        .where((u) => u.role == 'staff' || u.role == 'admin')
        .toList();
    final clientUsers =
        allCallable.where((u) => u.role == 'client').toList();
    final users = (isClient || widget.project != null)
        ? allCallable
        : (_roleSegment == 'team' ? teamUsers : clientUsers);

    return DraggableScrollableSheet(
      initialChildSize: 0.78,
      maxChildSize: 0.94,
      minChildSize: 0.45,
      expand: false,
      builder: (_, scrollCtrl) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: 10),
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: const Color(0xFFCBD5E1),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 14, 10),
            child: Row(
              children: [
                const Expanded(
                  child: Text(
                    'Call Directory',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.5,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(
                    Icons.close_rounded,
                    size: 20,
                    color: Color(0xFF64748B),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: const Color(0xFFE8ECF2),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFDDE3EC)),
              ),
              child: Row(
                children: [
                  for (final entry in const [
                    (false, '1-on-1 Call'),
                    (true, 'Group Call'),
                  ])
                    Expanded(
                      child: GestureDetector(
                        onTap: () => setState(() => _isGroup = entry.$1),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          padding: const EdgeInsets.symmetric(vertical: 9),
                          decoration: BoxDecoration(
                            color: _isGroup == entry.$1
                                ? Colors.white
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(10),
                            boxShadow: _isGroup == entry.$1
                                ? const [
                                    BoxShadow(
                                      color: Color(0x140F172A),
                                      blurRadius: 6,
                                      offset: Offset(0, 2),
                                    ),
                                  ]
                                : null,
                          ),
                          child: Center(
                            child: Text(
                              entry.$2,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: _isGroup == entry.$1
                                    ? FontWeight.w800
                                    : FontWeight.w600,
                                color: _isGroup == entry.$1
                                    ? const Color(0xFF0F172A)
                                    : const Color(0xFF64748B),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: TextField(
                decoration: InputDecoration(
                  prefixIcon: const Icon(
                    Icons.search_rounded,
                    size: 20,
                    color: Color(0xFF64748B),
                  ),
                  hintText: widget.currentUser.role == 'client'
                      ? 'Search assigned engineer or admin...'
                      : 'Search Admin, Staff, or Client...',
                  hintStyle: const TextStyle(
                    color: Color(0xFF94A3B8),
                    fontSize: 13.5,
                  ),
                  border: InputBorder.none,
                  enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none,
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                ),
                onChanged: (v) => setState(() => _search = v),
              ),
            ),
          ),
          if (_isGroup) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: TextField(
                  controller: _titleCtrl,
                  decoration: const InputDecoration(
                    prefixIcon: Icon(
                      Icons.edit_outlined,
                      size: 18,
                      color: Color(0xFF64748B),
                    ),
                    hintText: 'Group Call Title',
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  for (final mode in const [
                    ('video', 'Video', Icons.videocam_outlined),
                    ('audio', 'Voice Only', Icons.call_outlined),
                  ])
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: GestureDetector(
                        onTap: () => setState(() => _callType = mode.$1),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 150),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: _callType == mode.$1
                                ? const Color(0xFF0F172A)
                                : Colors.white,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: _callType == mode.$1
                                  ? const Color(0xFF0F172A)
                                  : const Color(0xFFE2E8F0),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                mode.$3,
                                size: 15,
                                color: _callType == mode.$1
                                    ? Colors.white
                                    : const Color(0xFF475569),
                              ),
                              const SizedBox(width: 5),
                              Text(
                                mode.$2,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: _callType == mode.$1
                                      ? Colors.white
                                      : const Color(0xFF475569),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          if (!isClient && widget.project == null) ...[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                children: [
                  _CallRoleTab(
                    label: 'Team',
                    count: teamUsers.length,
                    selected: _roleSegment == 'team',
                    onTap: () => setState(() => _roleSegment = 'team'),
                  ),
                  const SizedBox(width: 20),
                  _CallRoleTab(
                    label: 'Clients',
                    count: clientUsers.length,
                    selected: _roleSegment == 'clients',
                    onTap: () => setState(() => _roleSegment = 'clients'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ],
          Expanded(
            child: users.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(
                        widget.currentUser.role == 'client'
                            ? 'No assigned engineer or admin available yet.'
                            : 'No matching contacts found.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Color(0xFF64748B),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  )
                : ListView.builder(
                    controller: scrollCtrl,
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
                    itemCount: users.length,
                    itemBuilder: (_, i) {
                      final u = users[i];
                      final initial =
                          u.name.isNotEmpty ? u.name[0].toUpperCase() : '?';
                      final checked = _selectedUids.contains(u.uid);
                      final availColor = u.availability == 'available'
                          ? const Color(0xFF059669)
                          : u.availability == 'in_call'
                              ? const Color(0xFFD97706)
                              : const Color(0xFFDC2626);

                      return Container(
                        margin: const EdgeInsets.only(bottom: 9),
                        decoration: BoxDecoration(
                          color: _isGroup && checked
                              ? const Color(0xFF0F172A)
                              : Colors.white,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: _isGroup && checked
                                ? const Color(0xFF0F172A)
                                : const Color(0xFFE2E8F0),
                          ),
                        ),
                        child: Material(
                          color: Colors.transparent,
                          borderRadius: BorderRadius.circular(999),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: _isGroup
                                ? () {
                                    setState(() {
                                      if (checked) {
                                        _selectedUids.remove(u.uid);
                                      } else {
                                        _selectedUids.add(u.uid);
                                      }
                                    });
                                  }
                                : null,
                            child: Padding(
                              padding: const EdgeInsets.fromLTRB(
                                10,
                                9,
                                12,
                                9,
                              ),
                              child: Row(
                                children: [
                                  Stack(
                                    children: [
                                      CircleAvatar(
                                        radius: 20,
                                        backgroundColor: _isGroup && checked
                                            ? Colors.white.withValues(
                                                alpha: 0.16,
                                              )
                                            : (u.role == 'client'
                                                ? const Color(0xFFECFDF5)
                                                : const Color(0xFFF1F5F9)),
                                        child: Text(
                                          initial,
                                          style: TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w800,
                                            color: _isGroup && checked
                                                ? Colors.white
                                                : (u.role == 'client'
                                                    ? const Color(0xFF059669)
                                                    : const Color(0xFF0F172A)),
                                          ),
                                        ),
                                      ),
                                      Positioned(
                                        right: 0,
                                        bottom: 0,
                                        child: Container(
                                          width: 10,
                                          height: 10,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            color: availColor,
                                            border: Border.all(
                                              color: _isGroup && checked
                                                  ? const Color(0xFF0F172A)
                                                  : Colors.white,
                                              width: 2,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          u.name,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 14.5,
                                            fontWeight: FontWeight.w700,
                                            color: _isGroup && checked
                                                ? Colors.white
                                                : const Color(0xFF0F172A),
                                          ),
                                        ),
                                        Text(
                                          '${u.role.toUpperCase()} • ${u.availability.replaceAll('_', ' ')}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            color: _isGroup && checked
                                                ? Colors.white.withValues(
                                                    alpha: 0.7,
                                                  )
                                                : const Color(0xFF64748B),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  if (_isGroup)
                                    Padding(
                                      padding: const EdgeInsets.only(right: 6),
                                      child: Icon(
                                        checked
                                            ? Icons.check_circle_rounded
                                            : Icons.radio_button_unchecked,
                                        size: 21,
                                        color: checked
                                            ? const Color(0xFF34D399)
                                            : const Color(0xFFCBD5E1),
                                      ),
                                    )
                                  else ...[
                                    IconButton(
                                      tooltip: 'Voice Call',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () {
                                        Navigator.pop(context);
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) => DirectCallScreen(
                                              currentUser: widget.currentUser,
                                              calleeUid: u.uid,
                                              calleeName: u.name,
                                              projectId:
                                                  widget.project?.id ??
                                                  'general',
                                              projectTitle:
                                                  widget.project?.title ??
                                                  'TraceSync Direct Call',
                                              callType: 'audio',
                                            ),
                                          ),
                                        );
                                      },
                                      icon: Container(
                                        width: 36,
                                        height: 36,
                                        decoration: const BoxDecoration(
                                          color: Color(0xFFF1F5F9),
                                          shape: BoxShape.circle,
                                        ),
                                        child: const Icon(
                                          Icons.call_outlined,
                                          size: 17,
                                          color: Color(0xFF0F172A),
                                        ),
                                      ),
                                    ),
                                    IconButton(
                                      tooltip: 'Video Call',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () {
                                        Navigator.pop(context);
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) => DirectCallScreen(
                                              currentUser: widget.currentUser,
                                              calleeUid: u.uid,
                                              calleeName: u.name,
                                              projectId:
                                                  widget.project?.id ??
                                                  'general',
                                              projectTitle:
                                                  widget.project?.title ??
                                                  'TraceSync Direct Call',
                                              callType: 'video',
                                            ),
                                          ),
                                        );
                                      },
                                      icon: Container(
                                        width: 36,
                                        height: 36,
                                        decoration: const BoxDecoration(
                                          color: Color(0xFFECFDF5),
                                          shape: BoxShape.circle,
                                        ),
                                        child: const Icon(
                                          Icons.videocam_outlined,
                                          size: 18,
                                          color: Color(0xFF059669),
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),
          if (_isGroup)
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 14),
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF0F172A),
                    foregroundColor: Colors.white,
                    minimumSize: const Size.fromHeight(50),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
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
                                projectTitle:
                                    widget.project?.title ??
                                    'Team Engineering Room',
                                title: _titleCtrl.text,
                                callType: _callType,
                                invitedUids: _selectedUids.toList(),
                              ),
                            ),
                          );
                        },
                  icon: const Icon(Icons.groups_rounded, size: 19),
                  label: Text(
                    'Start Group Call (${_selectedUids.length + 1})',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
        ],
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

class _CallRoleTab extends StatelessWidget {
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  const _CallRoleTab({
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 14.5,
                    fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                    letterSpacing: -0.2,
                    color: selected
                        ? const Color(0xFF0F172A)
                        : const Color(0xFF94A3B8),
                  ),
                ),
                const SizedBox(width: 6),
                Text(
                  '$count',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: selected
                        ? const Color(0xFF059669)
                        : const Color(0xFFCBD5E1),
                  ),
                ),
              ],
            ),
          ),
          AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            height: 2.5,
            width: selected ? 28 : 0,
            decoration: BoxDecoration(
              color: const Color(0xFF0F172A),
              borderRadius: BorderRadius.circular(999),
            ),
          ),
        ],
      ),
    );
  }
}
