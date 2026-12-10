import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/pcb_models.dart';
import '../services/auth_service.dart';
import '../services/local_notification_service.dart';
import '../services/pcb_service.dart';
import '../services/webrtc_service.dart';
import '../widgets/call_screen.dart';
import 'client_projects_screen.dart';
import 'new_project_screen.dart';
import 'project_detail_screen.dart';

/// Role-aware mobile shell automatically rendering Client, Staff, or Admin dashboard.
class HomeShell extends StatefulWidget {
  final AuthService auth;
  final AppUser user;

  const HomeShell({super.key, required this.auth, required this.user});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  final _pcb = PcbService();
  final _webrtc = WebRtcSignalingService();
  int _adminNavIdx = 0;
  String _search = '';
  String _stageFilter = 'All';
  String _teamSegment = 'staff';
  String _alertFilter = 'all';
  bool _showSearch = false;
  StreamSubscription<List<AppNotification>>? _notifSub;
  StreamSubscription<List<CallSession>>? _callSub;
  final Set<String> _seenNotifIds = <String>{};
  final Set<String> _seenCallIds = <String>{};
  bool _initialNotifsLoaded = false;

  @override
  void initState() {
    super.initState();
    _setupSystemNotifications();
  }

  Future<void> _setupSystemNotifications() async {
    await LocalNotificationService.instance.init();
    await LocalNotificationService.instance.registerPushToken(widget.user.uid);

    _notifSub = _pcb.streamNotifications(widget.user).listen((items) {
      if (!_initialNotifsLoaded) {
        for (final n in items) {
          _seenNotifIds.add(n.id);
        }
        _initialNotifsLoaded = true;
        return;
      }

      for (final n in items) {
        if (_seenNotifIds.add(n.id) && !n.read) {
          LocalNotificationService.instance.show(
            key: n.id,
            title: n.title,
            body: n.body,
            isCall: n.type == 'incoming_call',
          );
        }
      }
    }, onError: (_) {});

    _callSub = _webrtc.streamIncomingCalls(widget.user.uid).listen((calls) {
      for (final c in calls) {
        if (_seenCallIds.add(c.id)) {
          LocalNotificationService.instance.show(
            key: 'call_${c.id}',
            title: 'Incoming ${c.callType == 'video' ? 'Video' : 'Voice'} Call',
            body: '${c.callerName} is calling about ${c.projectTitle}',
            isCall: true,
          );
        }
      }
    }, onError: (_) {});
  }

  @override
  void dispose() {
    _notifSub?.cancel();
    _callSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<AppUser>>(
      stream: _pcb.streamAllUsers(),
      builder: (_, usersSnap) {
        final allUsers = usersSnap.data ?? const [];

        return StreamBuilder<List<CallSession>>(
          stream: _webrtc.streamIncomingCalls(widget.user.uid),
          builder: (_, incomingSnap) {
            final incomingCalls = incomingSnap.data ?? const [];

            return StreamBuilder<List<GroupCallRoom>>(
              stream: _webrtc.streamActiveGroupCalls(widget.user.uid),
              builder: (_, groupSnap) {
                final activeGroups = (groupSnap.data ?? const [])
                    .where((g) => !g.activeUids.contains(widget.user.uid))
                    .toList();

                return Stack(
                  children: [
                    _buildRoleScaffold(allUsers),
                    if (incomingCalls.isNotEmpty)
                      Positioned(
                        left: 12,
                        right: 12,
                        bottom: 16,
                        child: _IncomingCallCard(
                          session: incomingCalls.first,
                          onAccept: () {
                            final s = incomingCalls.first;
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => DirectCallScreen(
                                  currentUser: widget.user,
                                  incomingCallId: s.id,
                                  incomingSession: s,
                                  projectId: s.projectId,
                                  projectTitle: s.projectTitle,
                                  callType: s.callType,
                                ),
                              ),
                            );
                          },
                          onDecline: () => _webrtc.endCallSession(
                            incomingCalls.first.id,
                            status: 'declined',
                          ),
                        ),
                      )
                    else if (activeGroups.isNotEmpty)
                      Positioned(
                        left: 12,
                        right: 12,
                        bottom: 16,
                        child: _IncomingGroupCard(
                          room: activeGroups.first,
                          onJoin: () {
                            final r = activeGroups.first;
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => GroupCallScreen(
                                  currentUser: widget.user,
                                  allUsers: allUsers,
                                  existingRoomId: r.id,
                                  projectId: r.projectId,
                                  projectTitle: r.projectTitle,
                                  title: r.title,
                                  callType: r.callType,
                                  invitedUids: r.invitedUids,
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                  ],
                );
              },
            );
          },
        );
      },
    );
  }

  Widget _buildRoleScaffold(List<AppUser> allUsers) {
    final isAdmin = widget.user.role == 'admin';
    final isStaff = widget.user.role == 'staff';

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                isAdmin
                    ? 'Admin'
                    : isStaff
                    ? 'Staff'
                    : 'Projects',
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F172A),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  isAdmin
                      ? 'CONSOLE'
                      : isStaff
                      ? 'DESK'
                      : 'CLIENT',
                  style: const TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.0,
                    color: Colors.white,
                  ),
                ),
              ),
            ],
          ),
        ),
        actions: [
          if (isAdmin || isStaff)
            PopupMenuButton<String>(
              tooltip: 'Availability',
              initialValue: widget.user.availability,
              onSelected: (v) =>
                  _pcb.updateUserAvailability(widget.user.uid, v),
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'available', child: Text('Available')),
                PopupMenuItem(value: 'in_call', child: Text('In Call')),
                PopupMenuItem(value: 'busy', child: Text('Busy')),
              ],
              child: Container(
                margin: const EdgeInsets.symmetric(vertical: 10),
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                decoration: BoxDecoration(
                  color: const Color(0xFFF1F5F9),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: widget.user.availability == 'available'
                            ? const Color(0xFF059669)
                            : widget.user.availability == 'in_call'
                            ? const Color(0xFFD97706)
                            : const Color(0xFFDC2626),
                      ),
                    ),
                    const SizedBox(width: 5),
                    Text(
                      widget.user.availability == 'in_call'
                          ? 'In Call'
                          : widget.user.availability == 'busy'
                          ? 'Busy'
                          : 'Ready',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          IconButton(
            tooltip: _showSearch ? 'Close search' : 'Search projects',
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            icon: Icon(
              _showSearch ? Icons.close_rounded : Icons.search_rounded,
              size: 20,
            ),
            onPressed: () => setState(() {
              _showSearch = !_showSearch;
              if (!_showSearch) _search = '';
            }),
          ),
          IconButton(
            tooltip: 'Team / Group Call',
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            icon: const Icon(Icons.call_outlined, size: 19),
            onPressed: () => showTeamCallSheet(
              context: context,
              currentUser: widget.user,
              allUsers: allUsers,
            ),
          ),
          IconButton(
            tooltip: 'Sign out',
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            icon: const Icon(Icons.logout_rounded, size: 19),
            onPressed: () => widget.auth.signOut(),
          ),
          const SizedBox(width: 6),
        ],
      ),
      floatingActionButton: isAdmin && _adminNavIdx == 0
          ? FloatingActionButton.extended(
              onPressed: () => _openNewProjectScreen(allUsers),
              backgroundColor: const Color(0xFF0F172A),
              foregroundColor: Colors.white,
              elevation: 4,
              shape: const StadiumBorder(),
              icon: const Icon(Icons.add_rounded, size: 20),
              label: const Text(
                'New Project',
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.2,
                ),
              ),
            )
          : null,
      bottomNavigationBar: (isAdmin || isStaff)
          ? Container(
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: Color(0xFFE2E8F0))),
              ),
              child: NavigationBar(
                backgroundColor: Colors.white,
                surfaceTintColor: Colors.transparent,
                indicatorColor: const Color(0xFFF1F5F9),
                selectedIndex: isAdmin
                    ? _adminNavIdx.clamp(0, 3)
                    : _adminNavIdx.clamp(0, 2),
                onDestinationSelected: (i) => setState(() => _adminNavIdx = i),
                destinations: isAdmin
                    ? const [
                        NavigationDestination(
                          icon: Icon(
                            Icons.folder_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.folder_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Projects',
                        ),
                        NavigationDestination(
                          icon: Icon(
                            Icons.people_outline,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.people_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Team',
                        ),
                        NavigationDestination(
                          icon: Icon(
                            Icons.forum_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.forum_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Standup',
                        ),
                        NavigationDestination(
                          icon: Icon(
                            Icons.notifications_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.notifications_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Alerts',
                        ),
                      ]
                    : const [
                        NavigationDestination(
                          icon: Icon(
                            Icons.folder_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.folder_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Projects',
                        ),
                        NavigationDestination(
                          icon: Icon(
                            Icons.forum_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.forum_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Standup',
                        ),
                        NavigationDestination(
                          icon: Icon(
                            Icons.notifications_outlined,
                            color: Color(0xFF64748B),
                          ),
                          selectedIcon: Icon(
                            Icons.notifications_rounded,
                            color: Color(0xFF0F172A),
                          ),
                          label: 'Alerts',
                        ),
                      ],
              ),
            )
          : null,
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 240),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        transitionBuilder: (child, anim) => FadeTransition(
          opacity: anim,
          child: SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0, 0.025),
              end: Offset.zero,
            ).animate(anim),
            child: child,
          ),
        ),
        child: KeyedSubtree(
          key: ValueKey('nav_${widget.user.role}_$_adminNavIdx'),
          child: isAdmin
              ? switch (_adminNavIdx) {
                  1 => _buildAdminTeamTab(allUsers),
                  2 => _StandupTabView(pcb: _pcb, currentUser: widget.user),
                  3 => _buildAlertsTab(allUsers),
                  _ => _buildProjectsList(allUsers),
                }
              : (isStaff
                    ? switch (_adminNavIdx) {
                        1 => _StandupTabView(
                          pcb: _pcb,
                          currentUser: widget.user,
                        ),
                        2 => _buildAlertsTab(allUsers),
                        _ => _buildProjectsList(allUsers),
                      }
                    : _buildProjectsList(allUsers)),
        ),
      ),
    );
  }

  Widget _buildProjectsList(List<AppUser> allUsers) {
    return StreamBuilder<List<PcbProject>>(
      stream: _pcb.streamProjectsForUser(widget.user),
      builder: (_, snap) {
        final projects = snap.data ?? const [];

        // Build ordered stage counts: standard stages first (if present), then custom stages.
        final stageCounts = <String, int>{};
        for (final p in projects) {
          stageCounts[p.stage] = (stageCounts[p.stage] ?? 0) + 1;
        }
        final orderedStages = <String>[
          for (final s in kPcbStages)
            if (stageCounts.containsKey(s)) s,
          for (final s in stageCounts.keys)
            if (!kPcbStages.contains(s)) s,
        ];
        final activeStageFilter =
            _stageFilter == 'All' || stageCounts.containsKey(_stageFilter)
            ? _stageFilter
            : 'All';

        final filtered = projects.where((p) {
          if (activeStageFilter != 'All' && p.stage != activeStageFilter) {
            return false;
          }
          final q = _search.trim().toLowerCase();
          if (q.isEmpty) return true;
          return p.title.toLowerCase().contains(q) ||
              p.stage.toLowerCase().contains(q) ||
              p.clientName.toLowerCase().contains(q);
        }).toList();

        return Column(
          children: [
            if (_showSearch)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFE2E8F0)),
                  ),
                  child: TextField(
                    autofocus: true,
                    decoration: const InputDecoration(
                      prefixIcon: Icon(
                        Icons.search_rounded,
                        color: Color(0xFF64748B),
                        size: 20,
                      ),
                      hintText: 'Search projects, stages, clients...',
                      hintStyle: TextStyle(
                        color: Color(0xFF94A3B8),
                        fontSize: 13.5,
                      ),
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                      contentPadding: EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 12,
                      ),
                    ),
                    onChanged: (v) => setState(() => _search = v),
                  ),
                ),
              ),
            if (projects.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 12, bottom: 8),
                child: SizedBox(
                  height: 38,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    children: [
                      _StageFilterPill(
                        label: 'All',
                        count: projects.length,
                        selected: activeStageFilter == 'All',
                        onTap: () => setState(() => _stageFilter = 'All'),
                      ),
                      for (final stage in orderedStages)
                        _StageFilterPill(
                          label: stage,
                          count: stageCounts[stage] ?? 0,
                          selected: activeStageFilter == stage,
                          onTap: () => setState(() => _stageFilter = stage),
                        ),
                    ],
                  ),
                ),
              ),
            Expanded(
              child: filtered.isEmpty
                  ? const Center(
                      child: Text(
                        'No projects found.',
                        style: TextStyle(
                          color: Color(0xFF64748B),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    )
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 6, 16, 96),
                      children: [
                        Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (int i = 0; i < filtered.length; i++) ...[
                                  Builder(
                                    builder: (_) {
                                      final p = filtered[i];
                                      final pct = stageProgressPercent(
                                        p.stage,
                                        p.customStages,
                                      );
                                      final staffName = p.assignedStaffName;
                                      final words = p.title
                                          .trim()
                                          .split(RegExp(r'\s+'))
                                          .where((w) => w.isNotEmpty)
                                          .toList();
                                      final initials = words.length >= 2
                                          ? '${words[0][0]}${words[1][0]}'
                                                .toUpperCase()
                                          : (p.title.isNotEmpty
                                                ? p.title
                                                      .substring(
                                                        0,
                                                        p.title.length >= 2
                                                            ? 2
                                                            : 1,
                                                      )
                                                      .toUpperCase()
                                                : 'PC');

                                      final isPriority = p.isPriority;
                                      return _StaggeredSlideFade(
                                        index: i,
                                        child: Container(
                                          margin: const EdgeInsets.only(
                                            bottom: 9,
                                          ),
                                          decoration: BoxDecoration(
                                            gradient: isPriority
                                                ? const LinearGradient(
                                                    colors: [
                                                      Color(0xFFFFFBEB),
                                                      Colors.white,
                                                    ],
                                                    begin: Alignment.topLeft,
                                                    end: Alignment.bottomRight,
                                                  )
                                                : null,
                                            color: isPriority
                                                ? null
                                                : Colors.white,
                                            borderRadius: BorderRadius.circular(
                                              20,
                                            ),
                                            border: Border.all(
                                              color: isPriority
                                                  ? const Color(0xFFFCD34D)
                                                  : const Color(0xFFE2E8F0),
                                              width: isPriority ? 1.3 : 1.0,
                                            ),
                                            boxShadow: [
                                              BoxShadow(
                                                color: isPriority
                                                    ? const Color(0x1FF59E0B)
                                                    : const Color(0x0B0F172A),
                                                blurRadius: 16,
                                                offset: const Offset(0, 6),
                                              ),
                                            ],
                                          ),
                                          child: Material(
                                            color: Colors.transparent,
                                            borderRadius: BorderRadius.circular(
                                              20,
                                            ),
                                            child: InkWell(
                                              borderRadius:
                                                  BorderRadius.circular(20),
                                          onLongPress:
                                              widget.user.role == 'admin'
                                              ? () => _openProjectActionsSheet(
                                                  p,
                                                  allUsers,
                                                )
                                              : null,
                                          onTap: () => Navigator.push(
                                            context,
                                            PageRouteBuilder<void>(
                                              transitionDuration:
                                                  const Duration(
                                                    milliseconds: 320,
                                                  ),
                                              reverseTransitionDuration:
                                                  const Duration(
                                                    milliseconds: 240,
                                                  ),
                                              pageBuilder:
                                                  (
                                                    _,
                                                    animation,
                                                    secondaryAnimation,
                                                  ) => ProjectDetailScreen(
                                                    initialProject: p,
                                                    currentUser: widget.user,
                                                    allUsers: allUsers,
                                                  ),
                                              transitionsBuilder:
                                                  (_, animation, __, child) {
                                                    final curved =
                                                        CurvedAnimation(
                                                          parent: animation,
                                                          curve: Curves
                                                              .easeOutCubic,
                                                          reverseCurve: Curves
                                                              .easeInCubic,
                                                        );
                                                    return FadeTransition(
                                                      opacity: curved,
                                                      child: ScaleTransition(
                                                        scale: Tween<double>(
                                                          begin: 0.95,
                                                          end: 1.0,
                                                        ).animate(curved),
                                                        child: child,
                                                      ),
                                                    );
                                                  },
                                            ),
                                          ),
                                          child: Padding(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 14,
                                              vertical: 11,
                                            ),
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Row(
                                                  children: [
                                                    Container(
                                                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                                      decoration: BoxDecoration(
                                                        color: isPriority ? const Color(0xFFFEF3C7) : const Color(0xFFECFDF5),
                                                        borderRadius: BorderRadius.circular(999),
                                                      ),
                                                      child: Row(
                                                        mainAxisSize: MainAxisSize.min,
                                                        children: [
                                                          Container(
                                                            width: 6,
                                                            height: 6,
                                                            decoration: BoxDecoration(
                                                              color: isPriority ? const Color(0xFFE11D48) : const Color(0xFF10B981),
                                                              shape: BoxShape.circle,
                                                            ),
                                                          ),
                                                          const SizedBox(width: 6),
                                                          Text(
                                                            p.stage,
                                                            style: TextStyle(
                                                              fontSize: 11,
                                                              fontWeight: FontWeight.w700,
                                                              color: isPriority ? const Color(0xFF92400E) : const Color(0xFF065F46),
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                    if (isPriority) ...[
                                                      const SizedBox(width: 6),
                                                      Container(
                                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                                        decoration: BoxDecoration(
                                                          color: const Color(0xFFE11D48),
                                                          borderRadius: BorderRadius.circular(999),
                                                        ),
                                                        child: const Row(
                                                          mainAxisSize: MainAxisSize.min,
                                                          children: [
                                                            Icon(Icons.local_fire_department_rounded, size: 11, color: Colors.white),
                                                            SizedBox(width: 3),
                                                            Text(
                                                              'IMPORTANT',
                                                              style: TextStyle(
                                                                fontSize: 9.5,
                                                                fontWeight: FontWeight.w800,
                                                                letterSpacing: 0.4,
                                                                color: Colors.white,
                                                              ),
                                                            ),
                                                          ],
                                                        ),
                                                      ),
                                                    ],
                                                    const Spacer(),
                                                    PopupMenuButton<String>(
                                                      padding: EdgeInsets.zero,
                                                      constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                                                      iconSize: 20,
                                                      icon: const Icon(Icons.more_vert_rounded, color: Color(0xFF64748B)),
                                                      onSelected: (val) async {
                                                        if (val == 'priority') {
                                                          await _pcb.toggleProjectPriority(projectId: p.id, isPriority: !isPriority);
                                                        } else if (val == 'assign') {
                                                          _openAssignSheet(p, allUsers);
                                                        } else if (val == 'delete') {
                                                          final ok = await showDialog<bool>(
                                                            context: context,
                                                            builder: (ctx) => AlertDialog(
                                                              title: const Text('Delete Project?'),
                                                              content: Text('Delete "${p.title}" permanently? This cannot be undone.'),
                                                              actions: [
                                                                TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
                                                                FilledButton(
                                                                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626)),
                                                                  onPressed: () => Navigator.pop(ctx, true),
                                                                  child: const Text('Delete'),
                                                                ),
                                                              ],
                                                            ),
                                                          );
                                                          if (ok == true) await _pcb.deleteProjectByAdmin(p.id);
                                                        }
                                                      },
                                                      itemBuilder: (_) => [
                                                        PopupMenuItem(
                                                          value: 'priority',
                                                          child: Row(
                                                            children: [
                                                              Icon(
                                                                isPriority ? Icons.star_rounded : Icons.star_outline_rounded,
                                                                size: 18,
                                                                color: const Color(0xFFD97706),
                                                              ),
                                                              const SizedBox(width: 10),
                                                              Text(
                                                                isPriority ? 'Remove Important' : 'Mark Very Important',
                                                                style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
                                                              ),
                                                            ],
                                                          ),
                                                        ),
                                                        if (widget.user.role == 'admin') ...[
                                                          const PopupMenuItem(
                                                            value: 'assign',
                                                            child: Row(
                                                              children: [
                                                                Icon(Icons.person_add_alt_1_rounded, size: 18, color: Color(0xFF059669)),
                                                                SizedBox(width: 10),
                                                                Text('Assign Engineer', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                                                              ],
                                                            ),
                                                          ),
                                                          const PopupMenuItem(
                                                            value: 'delete',
                                                            child: Row(
                                                              children: [
                                                                Icon(Icons.delete_outline_rounded, size: 18, color: Color(0xFFDC2626)),
                                                                SizedBox(width: 10),
                                                                Text('Delete Project', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5, color: Color(0xFFDC2626))),
                                                              ],
                                                            ),
                                                          ),
                                                        ],
                                                      ],
                                                    ),
                                                  ],
                                                ),
                                                const SizedBox(height: 6),
                                                Hero(
                                                  tag: 'project_title_${p.id}',
                                                  flightShuttleBuilder: (_, __, ___, ____, toHeroContext) => Material(
                                                    type: MaterialType.transparency,
                                                    child: toHeroContext.widget,
                                                  ),
                                                  child: Material(
                                                    type: MaterialType.transparency,
                                                    child: Text(
                                                      p.title,
                                                      maxLines: 1,
                                                      overflow: TextOverflow.ellipsis,
                                                      style: const TextStyle(
                                                        fontWeight: FontWeight.w800,
                                                        fontSize: 16.5,
                                                        letterSpacing: -0.4,
                                                        color: Color(0xFF0F172A),
                                                      ),
                                                    ),
                                                  ),
                                                ),
                                                const SizedBox(height: 2),
                                                Text(
                                                  [
                                                    if (widget.user.role == 'client')
                                                      (staffName ?? 'Awaiting Engineer')
                                                    else if (p.clientName.trim().isNotEmpty)
                                                      p.clientName.trim(),
                                                    if (p.pcbSpecs.layers.trim().isNotEmpty) p.pcbSpecs.layers.trim(),
                                                    if (p.pcbSpecs.quantity > 0) 'Qty ${p.pcbSpecs.quantity}',
                                                  ].join(' • '),
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, color: Color(0xFF64748B)),
                                                ),
                                                const SizedBox(height: 8),
                                                Container(
                                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                                  decoration: BoxDecoration(
                                                    color: isPriority ? const Color(0xFFFEF9EE) : const Color(0xFFF8FAFC),
                                                    borderRadius: BorderRadius.circular(12),
                                                  ),
                                                  child: Row(
                                                    children: [
                                                      Container(
                                                        width: 20,
                                                        height: 20,
                                                        alignment: Alignment.center,
                                                        decoration: BoxDecoration(
                                                          color: isPriority ? const Color(0xFFD97706) : const Color(0xFF0F172A),
                                                          borderRadius: BorderRadius.circular(6),
                                                        ),
                                                        child: Text(
                                                          initials,
                                                          style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: Colors.white),
                                                        ),
                                                      ),
                                                      const SizedBox(width: 8),
                                                      Expanded(
                                                        child: Text(
                                                          widget.user.role == 'admin' ? (staffName ?? 'Unassigned') : 'Tap to open workspace',
                                                          maxLines: 1,
                                                          overflow: TextOverflow.ellipsis,
                                                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF475569)),
                                                        ),
                                                      ),
                                                      SizedBox(
                                                        width: 64,
                                                        child: ClipRRect(
                                                          borderRadius: BorderRadius.circular(999),
                                                          child: LinearProgressIndicator(
                                                            value: (pct / 100).clamp(0.05, 1.0),
                                                            minHeight: 5,
                                                            backgroundColor: const Color(0xFFE2E8F0),
                                                            valueColor: AlwaysStoppedAnimation(isPriority ? const Color(0xFFF59E0B) : const Color(0xFF059669)),
                                                          ),
                                                        ),
                                                      ),
                                                      const SizedBox(width: 8),
                                                      Text(
                                                        '$pct%',
                                                        style: TextStyle(
                                                          fontSize: 12,
                                                          fontWeight: FontWeight.w800,
                                                          color: isPriority ? const Color(0xFFB45309) : const Color(0xFF0F172A),
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          ),
                                        ),
                                        ),
                                      );
                                    },
                                  ),
                                ],
                              ],
                            ),
                      ],
                    ),
            ),
          ],
        );
      },
    );
  }

  Widget _buildAdminTeamTab(List<AppUser> allUsers) {
    final staffUsers = allUsers
        .where((u) => u.role == 'staff' || u.role == 'admin')
        .toList();
    final clientUsers = allUsers.where((u) => u.role == 'client').toList();

    final q = _search.trim().toLowerCase();
    final visibleUsers = (_teamSegment == 'staff' ? staffUsers : clientUsers)
        .where((u) {
          if (q.isEmpty) return true;
          return u.name.toLowerCase().contains(q) ||
              u.email.toLowerCase().contains(q);
        })
        .toList();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
      children: [
        if (_showSearch) ...[
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: TextField(
              autofocus: true,
              decoration: const InputDecoration(
                prefixIcon: Icon(
                  Icons.search_rounded,
                  color: Color(0xFF64748B),
                  size: 20,
                ),
                hintText: 'Search by name or email...',
                hintStyle: TextStyle(color: Color(0xFF94A3B8), fontSize: 13.5),
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 12,
                ),
              ),
              onChanged: (v) => setState(() => _search = v),
            ),
          ),
          const SizedBox(height: 12),
        ],
        Row(
          children: [
            _TeamSegmentTab(
              label: 'Staff',
              count: staffUsers.length,
              selected: _teamSegment == 'staff',
              onTap: () => setState(() => _teamSegment = 'staff'),
            ),
            const SizedBox(width: 20),
            _TeamSegmentTab(
              label: 'Clients',
              count: clientUsers.length,
              selected: _teamSegment == 'clients',
              onTap: () => setState(() => _teamSegment = 'clients'),
            ),
            const Spacer(),
            TextButton.icon(
              onPressed: () => _openCreateUserSheet(),
              style: TextButton.styleFrom(
                foregroundColor: const Color(0xFF0F172A),
                backgroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 8,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                  side: const BorderSide(color: Color(0xFFE2E8F0)),
                ),
              ),
              icon: const Icon(Icons.add_rounded, size: 17),
              label: const Text(
                'Add',
                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        if (visibleUsers.isEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 64),
            child: Center(
              child: Text(
                _teamSegment == 'staff'
                    ? 'No staff members found.'
                    : 'No clients found.',
                style: const TextStyle(
                  color: Color(0xFF64748B),
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          )
        else
          for (final u in visibleUsers) _buildCleanMemberRow(u, allUsers),
      ],
    );
  }

  Widget _buildCleanMemberRow(AppUser u, List<AppUser> allUsers) {
    final isSelf = u.uid == widget.user.uid;
    final initial = u.name.isNotEmpty ? u.name[0].toUpperCase() : '?';

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: const [
          BoxShadow(
            color: Color(0x070F172A),
            blurRadius: 10,
            offset: Offset(0, 3),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => ClientProjectsScreen(
                targetUser: u,
                adminUser: widget.user,
                allUsers: allUsers,
              ),
            ),
          ),
          onLongPress: isSelf ? null : () => _openMemberActionsSheet(u),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(10, 10, 16, 10),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 21,
                  backgroundColor: u.role == 'client'
                      ? const Color(0xFFECFDF5)
                      : const Color(0xFFF1F5F9),
                  child: Text(
                    initial,
                    style: TextStyle(
                      color: u.role == 'client'
                          ? const Color(0xFF059669)
                          : const Color(0xFF0F172A),
                      fontWeight: FontWeight.w800,
                      fontSize: 15,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isSelf ? '${u.name} (You)' : u.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.2,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      const SizedBox(height: 1.5),
                      Text(
                        u.email,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF94A3B8),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                const Icon(
                  Icons.chevron_right_rounded,
                  size: 20,
                  color: Color(0xFFCBD5E1),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openMemberActionsSheet(AppUser u) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                u.name,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF0F172A),
                ),
              ),
              Text(
                u.email,
                style: const TextStyle(
                  fontSize: 12.5,
                  color: Color(0xFF64748B),
                ),
              ),
              const SizedBox(height: 12),
              if (u.role != 'staff')
                ListTile(
                  leading: const Icon(Icons.engineering_outlined),
                  title: const Text('Switch to Staff'),
                  onTap: () {
                    Navigator.pop(ctx);
                    _pcb.updateUserRole(uid: u.uid, role: 'staff');
                  },
                ),
              if (u.role != 'client')
                ListTile(
                  leading: const Icon(Icons.person_outline),
                  title: const Text('Switch to Client'),
                  onTap: () {
                    Navigator.pop(ctx);
                    _pcb.updateUserRole(uid: u.uid, role: 'client');
                  },
                ),
              if (u.role != 'admin')
                ListTile(
                  leading: const Icon(Icons.shield_outlined),
                  title: const Text('Make Admin'),
                  onTap: () {
                    Navigator.pop(ctx);
                    _pcb.updateUserRole(uid: u.uid, role: 'admin');
                  },
                ),
              ListTile(
                leading: const Icon(
                  Icons.delete_outline,
                  color: Color(0xFFDC2626),
                ),
                title: const Text(
                  'Delete Account',
                  style: TextStyle(color: Color(0xFFDC2626)),
                ),
                onTap: () {
                  Navigator.pop(ctx);
                  _pcb.deleteUserAccountByAdmin(u.uid);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatRelativeTime(int epochMs) {
    final diff = DateTime.now().millisecondsSinceEpoch - epochMs;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return '${(diff / 60000).floor()}m';
    if (diff < 86400000) return '${(diff / 3600000).floor()}h';
    final d = DateTime.fromMillisecondsSinceEpoch(epochMs);
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${months[d.month - 1]} ${d.day}';
  }

  String _dayGroupLabel(int epochMs) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final dt = DateTime.fromMillisecondsSinceEpoch(epochMs);
    final msgDay = DateTime(dt.year, dt.month, dt.day);
    final diffDays = today.difference(msgDay).inDays;
    if (diffDays <= 0) return 'TODAY';
    if (diffDays == 1) return 'YESTERDAY';
    return 'EARLIER';
  }

  int _tabIndexForNotificationType(String type) {
    return switch (type) {
      'new_message' => 0, // Chat
      'incoming_call' => 2, // Calls
      'new_image' => 3, // Layouts & Gerber
      _ => 1, // Stages
    };
  }

  Widget _buildAlertsTab(List<AppUser> allUsers) {
    return StreamBuilder<List<AppNotification>>(
      stream: _pcb.streamNotifications(widget.user),
      builder: (_, snap) {
        final raw = snap.data ?? const [];
        final q = _search.trim().toLowerCase();
        final searchFiltered = raw.where((n) {
          if (q.isEmpty) return true;
          return n.title.toLowerCase().contains(q) ||
              n.body.toLowerCase().contains(q);
        }).toList();

        final unreadTotal = searchFiltered.where((n) => !n.read).length;
        final msgTotal = searchFiltered
            .where((n) => n.type == 'new_message')
            .length;
        final callTotal = searchFiltered
            .where((n) => n.type == 'incoming_call')
            .length;

        final list = searchFiltered.where((n) {
          return switch (_alertFilter) {
            'unread' => !n.read,
            'messages' => n.type == 'new_message',
            'calls' => n.type == 'incoming_call',
            _ => true,
          };
        }).toList();

        return StreamBuilder<List<PcbProject>>(
          stream: _pcb.streamProjectsForUser(widget.user),
          builder: (_, projSnap) {
            final projects = projSnap.data ?? const [];

            final grouped = <String, List<AppNotification>>{};
            for (final n in list) {
              final key = _dayGroupLabel(n.createdAt);
              grouped.putIfAbsent(key, () => []).add(n);
            }
            const order = ['TODAY', 'YESTERDAY', 'EARLIER'];

            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              children: [
                if (_showSearch) ...[
                  Container(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    child: TextField(
                      autofocus: true,
                      decoration: const InputDecoration(
                        prefixIcon: Icon(
                          Icons.search_rounded,
                          color: Color(0xFF64748B),
                          size: 20,
                        ),
                        hintText: 'Search alerts...',
                        hintStyle: TextStyle(
                          color: Color(0xFF94A3B8),
                          fontSize: 13.5,
                        ),
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                      ),
                      onChanged: (v) => setState(() => _search = v),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                if (raw.isNotEmpty) ...[
                  SizedBox(
                    height: 38,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        _StageFilterPill(
                          label: 'All',
                          count: searchFiltered.length,
                          selected: _alertFilter == 'all',
                          onTap: () => setState(() => _alertFilter = 'all'),
                        ),
                        _StageFilterPill(
                          label: 'Unread',
                          count: unreadTotal,
                          selected: _alertFilter == 'unread',
                          onTap: () => setState(() => _alertFilter = 'unread'),
                        ),
                        _StageFilterPill(
                          label: 'Chats',
                          count: msgTotal,
                          selected: _alertFilter == 'messages',
                          onTap: () =>
                              setState(() => _alertFilter = 'messages'),
                        ),
                        _StageFilterPill(
                          label: 'Calls',
                          count: callTotal,
                          selected: _alertFilter == 'calls',
                          onTap: () => setState(() => _alertFilter = 'calls'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                if (unreadTotal > 0)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        GestureDetector(
                          onTap: () {
                            for (final n in searchFiltered.where(
                              (x) => !x.read,
                            )) {
                              _pcb.markNotificationRead(n.id);
                            }
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 6,
                            ),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: const Color(0xFFE2E8F0),
                              ),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.done_all_rounded,
                                  size: 14,
                                  color: Color(0xFF059669),
                                ),
                                SizedBox(width: 5),
                                Text(
                                  'Mark all read',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: Color(0xFF0F172A),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                if (list.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 72),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 56,
                          height: 56,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: const Icon(
                            Icons.notifications_none_rounded,
                            size: 26,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text(
                          'All caught up',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF0F172A),
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'New project updates, messages, and calls will appear here.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  for (final label in order)
                    if ((grouped[label] ?? const []).isNotEmpty) ...[
                      Padding(
                        padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
                        child: Text(
                          label,
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.2,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                      ),
                      for (final n in grouped[label]!)
                        _buildCleanAlertTile(n, projects, allUsers),
                      const SizedBox(height: 6),
                    ],
              ],
            );
          },
        );
      },
    );
  }

  Widget _buildCleanAlertTile(
    AppNotification n,
    List<PcbProject> projects,
    List<AppUser> allUsers,
  ) {
    final (IconData icon, Color bg, Color fg) = switch (n.type) {
      'new_message' => (
        Icons.chat_bubble_outline_rounded,
        const Color(0xFFECFDF5),
        const Color(0xFF059669),
      ),
      'incoming_call' => (
        Icons.call_outlined,
        const Color(0xFFFEF3C7),
        const Color(0xFFD97706),
      ),
      'new_image' => (
        Icons.image_outlined,
        const Color(0xFFE0F2FE),
        const Color(0xFF0284C7),
      ),
      _ => (
        Icons.layers_outlined,
        const Color(0xFFF1F5F9),
        const Color(0xFF0F172A),
      ),
    };

    final targetProject = projects.cast<PcbProject?>().firstWhere(
      (p) => p?.id == n.projectId,
      orElse: () => null,
    );

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: n.read ? const Color(0xFFF8FAFC) : Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: n.read ? const Color(0xFFE2E8F0) : const Color(0xFFCBD5E1),
        ),
        boxShadow: n.read
            ? null
            : const [
                BoxShadow(
                  color: Color(0x080F172A),
                  blurRadius: 10,
                  offset: Offset(0, 3),
                ),
              ],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: () {
            if (!n.read) _pcb.markNotificationRead(n.id);
            if (targetProject != null) {
              Navigator.push(
                context,
                PageRouteBuilder<void>(
                  transitionDuration: const Duration(milliseconds: 340),
                  reverseTransitionDuration: const Duration(milliseconds: 240),
                  pageBuilder: (_, _, _) => ProjectDetailScreen(
                    initialProject: targetProject,
                    currentUser: widget.user,
                    allUsers: allUsers,
                    initialTabIndex: _tabIndexForNotificationType(n.type),
                  ),
                  transitionsBuilder: (_, animation, _, child) {
                    final curved = CurvedAnimation(
                      parent: animation,
                      curve: Curves.easeOutCubic,
                      reverseCurve: Curves.easeInCubic,
                    );
                    return FadeTransition(
                      opacity: curved,
                      child: ScaleTransition(
                        scale: Tween<double>(
                          begin: 0.94,
                          end: 1.0,
                        ).animate(curved),
                        child: child,
                      ),
                    );
                  },
                ),
              );
            }
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
                  child: Icon(icon, size: 18, color: fg),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              n.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: n.read
                                    ? FontWeight.w600
                                    : FontWeight.w800,
                                letterSpacing: -0.2,
                                color: n.read
                                    ? const Color(0xFF475569)
                                    : const Color(0xFF0F172A),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            _formatRelativeTime(n.createdAt),
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF94A3B8),
                            ),
                          ),
                          if (!n.read) ...[
                            const SizedBox(width: 6),
                            Container(
                              width: 7,
                              height: 7,
                              decoration: const BoxDecoration(
                                color: Color(0xFF059669),
                                shape: BoxShape.circle,
                              ),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        n.body,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: Color(0xFF64748B),
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openNewProjectScreen(List<AppUser> allUsers) {
    Navigator.push(
      context,
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 300),
        reverseTransitionDuration: const Duration(milliseconds: 240),
        pageBuilder: (_, __, ___) =>
            NewProjectScreen(currentUser: widget.user, allUsers: allUsers),
        transitionsBuilder: (_, animation, __, child) {
          final curved = CurvedAnimation(
            parent: animation,
            curve: Curves.easeOutCubic,
            reverseCurve: Curves.easeInCubic,
          );
          return SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0, 1),
              end: Offset.zero,
            ).animate(curved),
            child: child,
          );
        },
      ),
    );
  }

  void _openProjectActionsSheet(PcbProject p, List<AppUser> allUsers) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE2E8F0),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Text(
                p.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.4,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 2),
              Text(
                p.stage,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF64748B),
                ),
              ),
              const SizedBox(height: 16),
              _SheetActionTile(
                icon: Icons.engineering_outlined,
                iconBg: const Color(0xFFF1F5F9),
                iconColor: const Color(0xFF0F172A),
                title: 'Assign Engineer',
                subtitle: p.assignedStaffName ?? 'Currently unassigned',
                onTap: () {
                  Navigator.pop(ctx);
                  _openAssignSheet(p, allUsers);
                },
              ),
              const SizedBox(height: 8),
              _SheetActionTile(
                icon: Icons.delete_outline_rounded,
                iconBg: const Color(0xFFFEF2F2),
                iconColor: const Color(0xFFDC2626),
                title: 'Delete Project',
                subtitle: 'Permanently remove this project',
                isDestructive: true,
                onTap: () async {
                  Navigator.pop(ctx);
                  final confirmed = await showDialog<bool>(
                    context: context,
                    builder: (dCtx) => AlertDialog(
                      backgroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(20),
                      ),
                      title: const Text(
                        'Delete Project?',
                        style: TextStyle(fontWeight: FontWeight.w800),
                      ),
                      content: Text(
                        'Permanently delete "${p.title}"? This cannot be undone.',
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(dCtx, false),
                          child: const Text('Cancel'),
                        ),
                        FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xFFDC2626),
                            foregroundColor: Colors.white,
                          ),
                          onPressed: () => Navigator.pop(dCtx, true),
                          child: const Text('Delete'),
                        ),
                      ],
                    ),
                  );
                  if (confirmed == true) {
                    await _pcb.deleteProjectByAdmin(p.id);
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _openAssignSheet(
    PcbProject project,
    List<AppUser> allUsers,
  ) async {
    final staff = allUsers.where((u) => u.role == 'staff').toList();
    await showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Assign Engineer to ${project.title}',
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          for (final s in staff)
            ListTile(
              title: Text(s.name),
              subtitle: Text(s.specialty ?? s.email),
              onTap: () async {
                await _pcb.assignStaffToProject(
                  project: project,
                  staff: s,
                  adminName: widget.user.name,
                );
                if (ctx.mounted) Navigator.pop(ctx);
              },
            ),
        ],
      ),
    );
  }

  Future<void> _openCreateUserSheet() async {
    String role = _teamSegment == 'staff' ? 'staff' : 'client';
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final pwdCtrl = TextEditingController(text: 'AronUser#2026');
    final specCtrl = TextEditingController();

    InputDecoration sheetInput(String hint, IconData icon) {
      return InputDecoration(
        hintText: hint,
        hintStyle: const TextStyle(color: Color(0xFF94A3B8), fontSize: 14),
        prefixIcon: Icon(icon, size: 19, color: const Color(0xFF64748B)),
        filled: true,
        fillColor: const Color(0xFFF8FAFC),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFF0F172A), width: 1.5),
        ),
      );
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
            20,
            12,
            20,
            MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE2E8F0),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'New Member',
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
                    onPressed: () => Navigator.pop(ctx),
                    icon: const Icon(
                      Icons.close_rounded,
                      size: 20,
                      color: Color(0xFF64748B),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: const Color(0xFFF1F5F9),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Row(
                  children: [
                    for (final entry in const [
                      ('client', 'Client'),
                      ('staff', 'Staff Engineer'),
                    ])
                      Expanded(
                        child: GestureDetector(
                          onTap: () => setSheetState(() => role = entry.$1),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 160),
                            padding: const EdgeInsets.symmetric(vertical: 10),
                            decoration: BoxDecoration(
                              color: role == entry.$1
                                  ? Colors.white
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(10),
                              boxShadow: role == entry.$1
                                  ? const [
                                      BoxShadow(
                                        color: Color(0x120F172A),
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
                                  fontSize: 13.5,
                                  fontWeight: role == entry.$1
                                      ? FontWeight.w800
                                      : FontWeight.w600,
                                  color: role == entry.$1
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
              const SizedBox(height: 14),
              TextField(
                controller: nameCtrl,
                textCapitalization: TextCapitalization.words,
                decoration: sheetInput(
                  'Full Name',
                  Icons.person_outline_rounded,
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: sheetInput(
                  'Email Address',
                  Icons.mail_outline_rounded,
                ),
              ),
              if (role == 'staff') ...[
                const SizedBox(height: 10),
                TextField(
                  controller: specCtrl,
                  decoration: sheetInput(
                    'Specialty (e.g. High-Speed PCB)',
                    Icons.work_outline_rounded,
                  ),
                ),
              ],
              const SizedBox(height: 10),
              TextField(
                controller: pwdCtrl,
                decoration: sheetInput(
                  'Temporary Password',
                  Icons.lock_outline_rounded,
                ),
              ),
              const SizedBox(height: 18),
              FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0F172A),
                  foregroundColor: Colors.white,
                  minimumSize: const Size.fromHeight(50),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                onPressed: () async {
                  final email = emailCtrl.text.trim();
                  final pwd = pwdCtrl.text;
                  await _pcb.createUserAccountByAdmin(
                    name: nameCtrl.text,
                    email: email,
                    role: role,
                    tempPassword: pwd,
                    specialty: specCtrl.text,
                  );
                  if (!ctx.mounted) return;
                  Navigator.pop(ctx);
                  if (mounted) {
                    final msg =
                        'Welcome to Aronlabz!\nLogin URL: https://emmibot123.github.io/clientportal/auth/\nEmail: $email\nTemporary Password: $pwd';
                    showDialog<void>(
                      context: context,
                      builder: (dCtx) => AlertDialog(
                        backgroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                        ),
                        title: const Text(
                          'Account Created',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                        content: Text('Email: $email\nTemp Password: $pwd'),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(dCtx),
                            child: const Text('Close'),
                          ),
                          FilledButton.icon(
                            icon: const Icon(Icons.chat, size: 17),
                            label: const Text('Share on WhatsApp'),
                            onPressed: () {
                              final url = Uri.parse(
                                'https://wa.me/?text=${Uri.encodeComponent(msg)}',
                              );
                              launchUrl(
                                url,
                                mode: LaunchMode.externalApplication,
                              );
                            },
                          ),
                        ],
                      ),
                    );
                  }
                },
                child: Text(
                  role == 'staff' ? 'Create Staff' : 'Create Client',
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.2,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _IncomingCallCard extends StatelessWidget {
  final CallSession session;
  final VoidCallback onAccept;
  final VoidCallback onDecline;

  const _IncomingCallCard({
    required this.session,
    required this.onAccept,
    required this.onDecline,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 6,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            const CircleAvatar(
              backgroundColor: Color(0xFF059669),
              child: Icon(Icons.call, color: Colors.white),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'Incoming ${session.callType} call',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF059669),
                    ),
                  ),
                  Text(
                    session.callerName,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
            TextButton(onPressed: onDecline, child: const Text('Decline')),
            FilledButton(onPressed: onAccept, child: const Text('Accept')),
          ],
        ),
      ),
    );
  }
}

class _IncomingGroupCard extends StatelessWidget {
  final GroupCallRoom room;
  final VoidCallback onJoin;

  const _IncomingGroupCard({required this.room, required this.onJoin});

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 6,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            const CircleAvatar(
              backgroundColor: Color(0xFF059669),
              child: Icon(Icons.groups, color: Colors.white),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text(
                    'Live Group Call',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF059669),
                    ),
                  ),
                  Text(
                    room.title,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
            FilledButton(onPressed: onJoin, child: const Text('Join')),
          ],
        ),
      ),
    );
  }
}

class _StandupTabView extends StatefulWidget {
  final PcbService pcb;
  final AppUser currentUser;

  const _StandupTabView({required this.pcb, required this.currentUser});

  @override
  State<_StandupTabView> createState() => _StandupTabViewState();
}

class _StandupTabViewState extends State<_StandupTabView> {
  final _ctrl = TextEditingController();
  String _category = 'completed';
  bool _sending = false;

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _ctrl.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await widget.pcb.sendStandupMessage(
        sender: widget.currentUser,
        category: _category,
        text: text,
      );
      _ctrl.clear();
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Expanded(
          child: StreamBuilder<List<Map<String, dynamic>>>(
            stream: widget.pcb.streamStandupMessages(),
            builder: (_, snap) {
              final items = snap.data ?? const [];
              if (items.isEmpty) {
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(32),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 54,
                          height: 54,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: const Icon(
                            Icons.forum_outlined,
                            size: 24,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Team Standup',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF0F172A),
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'Post completed work, progress, or blockers for Staff & Admin.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 12.5,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }
              return ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
                itemCount: items.length,
                itemBuilder: (_, i) {
                  final m = items[i];
                  final cat = (m['category'] as String?) ?? 'general';
                  final role = (m['senderRole'] as String?) ?? 'staff';
                  final (String label, Color bg, Color fg) = switch (cat) {
                    'completed' => (
                      'COMPLETED',
                      const Color(0xFFECFDF5),
                      const Color(0xFF065F46),
                    ),
                    'in_progress' => (
                      'IN PROGRESS',
                      const Color(0xFFE0F2FE),
                      const Color(0xFF0369A1),
                    ),
                    'blocker' => (
                      'BLOCKER',
                      const Color(0xFFFEF2F2),
                      const Color(0xFFDC2626),
                    ),
                    _ => (
                      'UPDATE',
                      const Color(0xFFF1F5F9),
                      const Color(0xFF334155),
                    ),
                  };
                  return Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x060F172A),
                          blurRadius: 10,
                          offset: Offset(0, 3),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Flexible(
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Flexible(
                                    child: Text(
                                      '${m['senderName'] ?? 'Team'}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w800,
                                        color: Color(0xFF0F172A),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    role.toUpperCase(),
                                    style: const TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w700,
                                      letterSpacing: 0.6,
                                      color: Color(0xFF94A3B8),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 3,
                              ),
                              decoration: BoxDecoration(
                                color: bg,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                label,
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 0.6,
                                  color: fg,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${m['text'] ?? ''}',
                          style: const TextStyle(
                            fontSize: 14,
                            height: 1.4,
                            color: Color(0xFF334155),
                          ),
                        ),
                      ],
                    ),
                  );
                },
              );
            },
          ),
        ),
        Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: Color(0xFFE2E8F0))),
          ),
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 32,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    for (final entry in const [
                      ('completed', 'Completed'),
                      ('in_progress', 'In Progress'),
                      ('blocker', 'Blocker'),
                      ('general', 'Update'),
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: GestureDetector(
                          onTap: () => setState(() => _category = entry.$1),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 150),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 11,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: _category == entry.$1
                                  ? const Color(0xFF0F172A)
                                  : const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: _category == entry.$1
                                    ? const Color(0xFF0F172A)
                                    : const Color(0xFFE2E8F0),
                              ),
                            ),
                            child: Text(
                              entry.$2,
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: _category == entry.$1
                                    ? Colors.white
                                    : const Color(0xFF475569),
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Container(
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: TextField(
                        controller: _ctrl,
                        textCapitalization: TextCapitalization.sentences,
                        style: const TextStyle(
                          fontSize: 14,
                          color: Color(0xFF0F172A),
                        ),
                        decoration: const InputDecoration(
                          hintText: 'Post standup update...',
                          hintStyle: TextStyle(
                            color: Color(0xFF94A3B8),
                            fontSize: 13.5,
                          ),
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          contentPadding: EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 11,
                          ),
                          filled: false,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  GestureDetector(
                    onTap: _sending ? null : _send,
                    child: Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: _sending
                            ? const Color(0xFF94A3B8)
                            : const Color(0xFF0F172A),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.arrow_upward_rounded,
                        color: Colors.white,
                        size: 19,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _StageFilterPill extends StatelessWidget {
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  const _StageFilterPill({
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? const Color(0xFF0F172A) : Colors.white,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected
                  ? const Color(0xFF0F172A)
                  : const Color(0xFFE2E8F0),
            ),
            boxShadow: selected
                ? const [
                    BoxShadow(
                      color: Color(0x1F0F172A),
                      blurRadius: 8,
                      offset: Offset(0, 3),
                    ),
                  ]
                : null,
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                label,
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                  letterSpacing: -0.1,
                  color: selected ? Colors.white : const Color(0xFF475569),
                ),
              ),
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 6,
                  vertical: 1.5,
                ),
                decoration: BoxDecoration(
                  color: selected
                      ? Colors.white.withValues(alpha: 0.16)
                      : const Color(0xFFF1F5F9),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '$count',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w800,
                    color: selected ? Colors.white : const Color(0xFF0F172A),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TeamSegmentTab extends StatelessWidget {
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  const _TeamSegmentTab({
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
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 15,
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
                    fontSize: 12,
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
            duration: const Duration(milliseconds: 180),
            height: 2.5,
            width: selected ? 32 : 0,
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

class _SheetActionTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;
  final bool isDestructive;
  final VoidCallback onTap;

  const _SheetActionTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    this.isDestructive = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: iconBg,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, size: 19, color: iconColor),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                          color: isDestructive
                              ? const Color(0xFFDC2626)
                              : const Color(0xFF0F172A),
                        ),
                      ),
                      Text(
                        subtitle,
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF64748B),
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(
                  Icons.chevron_right_rounded,
                  size: 20,
                  color: Color(0xFFCBD5E1),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StaggeredSlideFade extends StatelessWidget {
  final int index;
  final Widget child;

  const _StaggeredSlideFade({required this.index, required this.child});

  @override
  Widget build(BuildContext context) {
    final delayMs = (index * 45).clamp(0, 270);
    final totalMs = 260 + delayMs;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.0, end: 1.0),
      duration: Duration(milliseconds: totalMs),
      curve: Curves.easeOutCubic,
      builder: (_, t, c) {
        final start = delayMs / totalMs;
        final local = ((t - start) / (1.0 - start)).clamp(0.0, 1.0);
        return Opacity(
          opacity: local,
          child: Transform.translate(
            offset: Offset(0, 14 * (1.0 - local)),
            child: c,
          ),
        );
      },
      child: child,
    );
  }
}

class _PressableScale extends StatefulWidget {
  final Widget child;

  const _PressableScale({required this.child});

  @override
  State<_PressableScale> createState() => _PressableScaleState();
}

class _PressableScaleState extends State<_PressableScale> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: (_) => setState(() => _pressed = true),
      onPointerUp: (_) => setState(() => _pressed = false),
      onPointerCancel: (_) => setState(() => _pressed = false),
      child: AnimatedScale(
        scale: _pressed ? 0.975 : 1.0,
        duration: const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
  }
}
