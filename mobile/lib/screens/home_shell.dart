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
import 'project_detail_screen.dart';

/// Role-aware mobile shell automatically rendering Client, Staff, or Admin dashboard.
class HomeShell extends StatefulWidget {
  final AuthService auth;
  final AppUser user;

  const HomeShell({
    super.key,
    required this.auth,
    required this.user,
  });

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  final _pcb = PcbService();
  final _webrtc = WebRtcSignalingService();
  int _adminNavIdx = 0;
  String _search = '';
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
    });

    _callSub = _webrtc.streamIncomingCalls(widget.user.uid).listen((calls) {
      for (final c in calls) {
        if (_seenCallIds.add(c.id)) {
          LocalNotificationService.instance.show(
            key: 'call_${c.id}',
            title:
                'Incoming ${c.callType == 'video' ? 'Video' : 'Voice'} Call',
            body: '${c.callerName} is calling about ${c.projectTitle}',
            isCall: true,
          );
        }
      }
    });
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
        title: Text(
          isAdmin
              ? 'Admin Console'
              : isStaff
                  ? 'Staff Workspace'
                  : 'Client Portal',
        ),
        actions: [
          if (isAdmin || isStaff)
            DropdownButton<String>(
              value: widget.user.availability,
              underline: const SizedBox.shrink(),
              items: const [
                DropdownMenuItem(value: 'available', child: Text('Available')),
                DropdownMenuItem(value: 'in_call', child: Text('In Call')),
                DropdownMenuItem(value: 'busy', child: Text('Busy')),
              ],
              onChanged: (v) {
                if (v != null) {
                  _pcb.updateUserAvailability(widget.user.uid, v);
                }
              },
            ),
          if (isAdmin || isStaff)
            IconButton(
              tooltip: 'Team Standup Group',
              icon: const Icon(Icons.forum_outlined),
              onPressed: () => showModalBottomSheet<void>(
                context: context,
                isScrollControlled: true,
                useSafeArea: true,
                builder: (_) => _StandupSheet(
                  pcb: _pcb,
                  currentUser: widget.user,
                ),
              ),
            ),
          IconButton(
            tooltip: 'Team / Group Call',
            icon: const Icon(Icons.call_outlined),
            onPressed: () => showTeamCallSheet(
              context: context,
              currentUser: widget.user,
              allUsers: allUsers,
            ),
          ),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => widget.auth.signOut(),
          ),
        ],
      ),
      floatingActionButton: isAdmin
          ? FloatingActionButton.extended(
              onPressed: () => _openAdminNewProjectSheet(allUsers),
              icon: const Icon(Icons.add),
              label: const Text('New Project'),
            )
          : (!isStaff
              ? FloatingActionButton.extended(
                  onPressed: _openClientNewProjectSheet,
                  icon: const Icon(Icons.add),
                  label: const Text('New Project'),
                )
              : null),
      bottomNavigationBar: isAdmin
          ? NavigationBar(
              selectedIndex: _adminNavIdx,
              onDestinationSelected: (i) => setState(() => _adminNavIdx = i),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.folder_outlined),
                  label: 'Projects',
                ),
                NavigationDestination(
                  icon: Icon(Icons.people_outline),
                  label: 'Team',
                ),
                NavigationDestination(
                  icon: Icon(Icons.notifications_outlined),
                  label: 'Alerts',
                ),
              ],
            )
          : null,
      body: isAdmin && _adminNavIdx == 1
          ? _buildAdminTeamTab(allUsers)
          : isAdmin && _adminNavIdx == 2
              ? _buildAlertsTab()
              : _buildProjectsList(allUsers),
    );
  }

  Widget _buildProjectsList(List<AppUser> allUsers) {
    return StreamBuilder<List<PcbProject>>(
      stream: _pcb.streamProjectsForUser(widget.user),
      builder: (_, snap) {
        final projects = snap.data ?? const [];
        final filtered = projects.where((p) {
          final q = _search.trim().toLowerCase();
          if (q.isEmpty) return true;
          return p.title.toLowerCase().contains(q) ||
              p.stage.toLowerCase().contains(q) ||
              p.clientName.toLowerCase().contains(q);
        }).toList();

        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: TextField(
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search),
                  hintText: 'Search projects...',
                ),
                onChanged: (v) => setState(() => _search = v),
              ),
            ),
            Expanded(
              child: filtered.isEmpty
                  ? const Center(child: Text('No projects found.'))
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 80),
                      itemCount: filtered.length,
                      itemBuilder: (_, i) {
                        final p = filtered[i];
                        final pct = stageProgressPercent(p.stage, p.customStages);
                        return Card(
                          margin: const EdgeInsets.only(bottom: 10),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(10),
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => ProjectDetailScreen(
                                  initialProject: p,
                                  currentUser: widget.user,
                                  allUsers: allUsers,
                                ),
                              ),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          p.title,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w600,
                                            fontSize: 15,
                                          ),
                                        ),
                                      ),
                                      Text(
                                        '$pct%',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w600,
                                          color: Color(0xFF059669),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${p.stage} • ${p.pcbSpecs.layers} • Qty ${p.pcbSpecs.quantity}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: Color(0xFF52525B),
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  LinearProgressIndicator(value: pct / 100),
                                  if (widget.user.role == 'admin') ...[
                                    const SizedBox(height: 10),
                                    Row(
                                      children: [
                                        OutlinedButton(
                                          onPressed: () =>
                                              _openAssignSheet(p, allUsers),
                                          child: Text(
                                            p.assignedStaffName ?? 'Assign Staff',
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        IconButton(
                                          icon: const Icon(
                                            Icons.delete_outline,
                                            color: Colors.red,
                                          ),
                                          onPressed: () =>
                                              _pcb.deleteProjectByAdmin(p.id),
                                        ),
                                      ],
                                    ),
                                  ],
                                ],
                              ),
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
  }

  Widget _buildAdminTeamTab(List<AppUser> allUsers) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        FilledButton.icon(
          icon: const Icon(Icons.person_add_outlined),
          label: const Text('Create User Account (Client / Staff)'),
          onPressed: () => _openCreateUserSheet(),
        ),
        const SizedBox(height: 12),
        for (final u in allUsers)
          Card(
            child: ListTile(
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
              title: Text(u.name),
              subtitle: Text('${u.email} • ${u.role.toUpperCase()}'),
              trailing: u.uid != widget.user.uid
                  ? Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        DropdownButton<String>(
                          value: u.role,
                          underline: const SizedBox.shrink(),
                          items: const [
                            DropdownMenuItem(value: 'client', child: Text('Client')),
                            DropdownMenuItem(value: 'staff', child: Text('Staff')),
                            DropdownMenuItem(value: 'admin', child: Text('Admin')),
                          ],
                          onChanged: (r) {
                            if (r != null) {
                              _pcb.updateUserRole(uid: u.uid, role: r);
                            }
                          },
                        ),
                        IconButton(
                          icon: const Icon(Icons.delete_outline, color: Colors.red),
                          onPressed: () => _pcb.deleteUserAccountByAdmin(u.uid),
                        ),
                      ],
                    )
                  : const Text('You'),
            ),
          ),
      ],
    );
  }

  Widget _buildAlertsTab() {
    return StreamBuilder<List<AppNotification>>(
      stream: _pcb.streamNotifications(widget.user),
      builder: (_, snap) {
        final list = snap.data ?? const [];
        if (list.isEmpty) {
          return const Center(child: Text('No alerts yet.'));
        }
        return ListView.builder(
          padding: const EdgeInsets.all(16),
          itemCount: list.length,
          itemBuilder: (_, i) {
            final n = list[i];
            return Card(
              child: ListTile(
                title: Text(n.title),
                subtitle: Text(n.body),
                trailing: n.read
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.done),
                        onPressed: () => _pcb.markNotificationRead(n.id),
                      ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _openAdminNewProjectSheet(List<AppUser> allUsers) async {
    final clients = allUsers.where((u) => u.role == 'client').toList();
    final staffList = allUsers.where((u) => u.role == 'staff').toList();
    String? selectedClientUid = clients.isNotEmpty ? clients.first.uid : null;
    String? selectedStaffUid = staffList.isNotEmpty ? staffList.first.uid : null;
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final dimCtrl = TextEditingController(text: '100x80');
    final qtyCtrl = TextEditingController(text: '10');
    bool showDimensions = true;
    bool showQuantity = true;
    final customFields = <Map<String, TextEditingController>>[];

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            16,
            16,
            MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Create New Project',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: selectedClientUid,
                  decoration: const InputDecoration(labelText: 'Select Client'),
                  items: clients
                      .map(
                        (c) => DropdownMenuItem(
                          value: c.uid,
                          child: Text('${c.name} (${c.email})'),
                        ),
                      )
                      .toList(),
                  onChanged: (v) => setSheetState(() => selectedClientUid = v),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String?>(
                  initialValue: selectedStaffUid,
                  decoration: const InputDecoration(
                    labelText: 'Assign Staff Engineer',
                  ),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('Unassigned'),
                    ),
                    ...staffList.map(
                      (s) => DropdownMenuItem<String?>(
                        value: s.uid,
                        child: Text(s.name),
                      ),
                    ),
                  ],
                  onChanged: (v) => setSheetState(() => selectedStaffUid = v),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Project Title'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Description / Notes',
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    FilterChip(
                      label: const Text('Dimensions'),
                      selected: showDimensions,
                      onSelected: (v) => setSheetState(() => showDimensions = v),
                    ),
                    FilterChip(
                      label: const Text('Quantity'),
                      selected: showQuantity,
                      onSelected: (v) => setSheetState(() => showQuantity = v),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.add, size: 16),
                      label: const Text('Add Field'),
                      onPressed: () => setSheetState(() {
                        customFields.add({
                          'label': TextEditingController(),
                          'value': TextEditingController(),
                        });
                      }),
                    ),
                  ],
                ),
                if (showDimensions || showQuantity) ...[
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      if (showDimensions)
                        Expanded(
                          child: TextField(
                            controller: dimCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Dimensions (mm)',
                            ),
                          ),
                        ),
                      if (showDimensions && showQuantity)
                        const SizedBox(width: 10),
                      if (showQuantity)
                        Expanded(
                          child: TextField(
                            controller: qtyCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(
                              labelText: 'Quantity',
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
                for (int i = 0; i < customFields.length; i++) ...[
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: customFields[i]['label'],
                          decoration: const InputDecoration(
                            labelText: 'Field Name',
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: customFields[i]['value'],
                          decoration: const InputDecoration(
                            labelText: 'Value',
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Remove field',
                        icon: const Icon(Icons.delete_outline, color: Colors.red),
                        onPressed: () => setSheetState(() {
                          customFields.removeAt(i);
                        }),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 14),
                FilledButton(
                  onPressed: () async {
                    if (selectedClientUid == null ||
                        titleCtrl.text.trim().isEmpty) {
                      return;
                    }
                    final client = clients.firstWhere(
                      (c) => c.uid == selectedClientUid,
                    );
                    final staff = selectedStaffUid != null
                        ? staffList.firstWhere((s) => s.uid == selectedStaffUid)
                        : null;
                    await _pcb.createProjectByAdmin(
                      client: client,
                      staff: staff,
                      adminName: widget.user.name,
                      title: titleCtrl.text,
                      description: descCtrl.text,
                      specs: PcbSpecs(
                        layers: '4 Layers (2oz Copper)',
                        dimensionsMm: showDimensions && dimCtrl.text.trim().isNotEmpty
                            ? dimCtrl.text.trim()
                            : 'N/A',
                        thicknessMm: '1.6 mm',
                        surfaceFinish: 'ENIG (Gold)',
                        solderMask: 'Aron Emerald Green',
                        quantity: showQuantity
                            ? (int.tryParse(qtyCtrl.text) ?? 10)
                            : 1,
                        urgency: 'Standard',
                      ),
                      customFields: customFields
                          .map(
                            (cf) => {
                              'label': cf['label']!.text.trim(),
                              'value': cf['value']!.text.trim(),
                            },
                          )
                          .where((cf) => cf['label']!.isNotEmpty)
                          .toList(),
                    );
                    if (ctx.mounted) Navigator.pop(ctx);
                  },
                  child: const Text('Create Project'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _openClientNewProjectSheet() async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final dimCtrl = TextEditingController(text: '100x80');
    final qtyCtrl = TextEditingController(text: '10');

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          16,
          16,
          16,
          MediaQuery.of(ctx).viewInsets.bottom + 16,
        ),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Submit New Project',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(labelText: 'Project Title'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Description / Requirements',
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: dimCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Dimensions (mm)',
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: qtyCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Quantity'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: () async {
                  if (titleCtrl.text.trim().isEmpty) return;
                  await _pcb.createProjectByClient(
                    client: widget.user,
                    title: titleCtrl.text,
                    description: descCtrl.text,
                    specs: PcbSpecs(
                      layers: '4 Layers (2oz Copper)',
                      dimensionsMm: dimCtrl.text.trim().isNotEmpty
                          ? dimCtrl.text.trim()
                          : '100x80',
                      thicknessMm: '1.6 mm',
                      surfaceFinish: 'ENIG (Gold)',
                      solderMask: 'Aron Emerald Green',
                      quantity: int.tryParse(qtyCtrl.text) ?? 10,
                      urgency: 'Standard',
                    ),
                  );
                  if (ctx.mounted) Navigator.pop(ctx);
                },
                child: const Text('Submit Project'),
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
    String role = 'client';
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final pwdCtrl = TextEditingController(text: 'AronUser#2026');
    final specCtrl = TextEditingController();

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            16,
            16,
            MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Create User Account',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: role,
                decoration: const InputDecoration(labelText: 'Role'),
                items: const [
                  DropdownMenuItem(value: 'client', child: Text('Client')),
                  DropdownMenuItem(value: 'staff', child: Text('Staff Engineer')),
                ],
                onChanged: (v) {
                  if (v != null) setSheetState(() => role = v);
                },
              ),
              const SizedBox(height: 8),
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Full Name'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: emailCtrl,
                decoration: const InputDecoration(labelText: 'Email'),
              ),
              if (role == 'staff') ...[
                const SizedBox(height: 8),
                TextField(
                  controller: specCtrl,
                  decoration: const InputDecoration(labelText: 'Specialty'),
                ),
              ],
              const SizedBox(height: 8),
              TextField(
                controller: pwdCtrl,
                decoration: const InputDecoration(labelText: 'Temp Password'),
              ),
              const SizedBox(height: 12),
              FilledButton(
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
                        title: const Text('Account Created'),
                        content: Text('Email: $email\nTemp Password: $pwd'),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(dCtx),
                            child: const Text('Close'),
                          ),
                          FilledButton.icon(
                            icon: const Icon(Icons.chat),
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
                child: Text(role == 'staff' ? 'Create Staff' : 'Create Client'),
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

class _StandupSheet extends StatefulWidget {
  final PcbService pcb;
  final AppUser currentUser;

  const _StandupSheet({required this.pcb, required this.currentUser});

  @override
  State<_StandupSheet> createState() => _StandupSheetState();
}

class _StandupSheetState extends State<_StandupSheet> {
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
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + bottomInset),
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.72,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.groups_outlined, color: Color(0xFF059669)),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Staff & Admin Standup Group',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Expanded(
              child: StreamBuilder<List<Map<String, dynamic>>>(
                stream: widget.pcb.streamStandupMessages(),
                builder: (_, snap) {
                  final items = snap.data ?? const [];
                  if (items.isEmpty) {
                    return const Center(
                      child: Text(
                        'No standup updates yet. Post your completed work below.',
                        textAlign: TextAlign.center,
                      ),
                    );
                  }
                  return ListView.separated(
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, i) {
                      final m = items[i];
                      final cat = (m['category'] as String?) ?? 'general';
                      final role = (m['senderRole'] as String?) ?? 'staff';
                      final catLabel = cat == 'completed'
                          ? 'Completed'
                          : cat == 'in_progress'
                              ? 'In Progress'
                              : cat == 'blocker'
                                  ? 'Blocker'
                                  : 'Update';
                      return Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: Colors.grey.withAlpha(70)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${m['senderName'] ?? 'Team'} (${role.toUpperCase()}) • $catLabel',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text('${m['text'] ?? ''}'),
                          ],
                        ),
                      );
                    },
                  );
                },
              ),
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: const InputDecoration(
                isDense: true,
                border: OutlineInputBorder(),
              ),
              items: const [
                DropdownMenuItem(
                  value: 'completed',
                  child: Text('Work Completed'),
                ),
                DropdownMenuItem(
                  value: 'in_progress',
                  child: Text('In Progress'),
                ),
                DropdownMenuItem(
                  value: 'blocker',
                  child: Text('Blocker / Need Help'),
                ),
                DropdownMenuItem(
                  value: 'general',
                  child: Text('General Update'),
                ),
              ],
              onChanged: (v) {
                if (v != null) setState(() => _category = v);
              },
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    decoration: const InputDecoration(
                      hintText: 'Post completed work or standup update...',
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton.icon(
                  onPressed: _sending ? null : _send,
                  icon: const Icon(Icons.send, size: 16),
                  label: const Text('Post'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
