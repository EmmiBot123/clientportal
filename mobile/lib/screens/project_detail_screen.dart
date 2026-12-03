import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/pcb_models.dart';
import '../services/pcb_service.dart';
import '../services/webrtc_service.dart';
import '../widgets/call_screen.dart';

class ProjectDetailScreen extends StatefulWidget {
  final PcbProject initialProject;
  final AppUser currentUser;
  final List<AppUser> allUsers;
  final VoidCallback? onReorder;
  final int initialTabIndex;

  const ProjectDetailScreen({
    super.key,
    required this.initialProject,
    required this.currentUser,
    required this.allUsers,
    this.onReorder,
    this.initialTabIndex = 0,
  });

  @override
  State<ProjectDetailScreen> createState() => _ProjectDetailScreenState();
}

class _ProjectDetailScreenState extends State<ProjectDetailScreen>
    with SingleTickerProviderStateMixin {
  final _pcb = PcbService();
  final _webrtc = WebRtcSignalingService();
  final _picker = ImagePicker();
  final _msgCtrl = TextEditingController();
  final _stageNoteCtrl = TextEditingController();
  final _newStageCtrl = TextEditingController();
  final _newCheckCtrl = TextEditingController();
  final _courierCtrl = TextEditingController();
  final _trackingCtrl = TextEditingController();
  final _trackUrlCtrl = TextEditingController();

  late TabController _tabs;
  late String _nextStage;
  late String _activeChannel;
  String _shipStatus = 'preparing';
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(
      length: 5,
      vsync: this,
      initialIndex: widget.initialTabIndex.clamp(0, 4),
    );
    _activeChannel =
        widget.currentUser.role == 'admin' ? 'group' : 'staff_client';
    _nextStage = widget.initialProject.stage;
    _courierCtrl.text = widget.initialProject.shippingInfo?.courier ?? '';
    _trackingCtrl.text =
        widget.initialProject.shippingInfo?.trackingNumber ?? '';
    _trackUrlCtrl.text = widget.initialProject.shippingInfo?.trackingUrl ?? '';
    _shipStatus = widget.initialProject.shippingInfo?.status ?? 'preparing';
  }

  @override
  void dispose() {
    _tabs.dispose();
    _msgCtrl.dispose();
    _stageNoteCtrl.dispose();
    _newStageCtrl.dispose();
    _newCheckCtrl.dispose();
    _courierCtrl.dispose();
    _trackingCtrl.dispose();
    _trackUrlCtrl.dispose();
    super.dispose();
  }

  bool get _canEditEngineering =>
      widget.currentUser.role == 'staff' || widget.currentUser.role == 'admin';

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<PcbProject>>(
      stream: _pcb.streamProjectsForUser(widget.currentUser),
      builder: (_, projSnap) {
        final project = (projSnap.data ?? const [])
                .cast<PcbProject?>()
                .firstWhere(
                  (p) => p?.id == widget.initialProject.id,
                  orElse: () => widget.initialProject,
                ) ??
            widget.initialProject;

        return Scaffold(
          appBar: AppBar(
            title: Text(project.title, overflow: TextOverflow.ellipsis),
            actions: [
              IconButton(
                tooltip: 'Call / Group Call',
                icon: const Icon(Icons.call_outlined),
                onPressed: () => showTeamCallSheet(
                  context: context,
                  currentUser: widget.currentUser,
                  allUsers: widget.allUsers,
                  project: project,
                ),
              ),
              if (widget.onReorder != null)
                IconButton(
                  tooltip: 'Reorder / Clone',
                  icon: const Icon(Icons.copy_outlined),
                  onPressed: () {
                    Navigator.pop(context);
                    widget.onReorder!();
                  },
                ),
            ],
            bottom: TabBar(
              controller: _tabs,
              isScrollable: true,
              tabs: const [
                Tab(text: 'Stages'),
                Tab(text: 'DFM & Ship'),
                Tab(text: 'Photos'),
                Tab(text: 'Chat'),
                Tab(text: 'Calls'),
              ],
            ),
          ),
          body: TabBarView(
            controller: _tabs,
            children: [
              _buildStagesTab(project),
              _buildDfmShippingTab(project),
              _buildPhotosTab(project),
              _buildChatTab(project),
              _buildCallsTab(project),
            ],
          ),
        );
      },
    );
  }

  Widget _buildStagesTab(PcbProject project) {
    final stages = project.customStages.isNotEmpty
        ? project.customStages
        : kPcbStages;
    final pct = stageProgressPercent(project.stage, stages);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      project.stage,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF059669),
                      ),
                    ),
                    Text('$pct%', style: const TextStyle(fontWeight: FontWeight.w600)),
                  ],
                ),
                const SizedBox(height: 8),
                LinearProgressIndicator(value: pct / 100),
                const SizedBox(height: 12),
                Text(project.description, style: const TextStyle(fontSize: 13)),
                const SizedBox(height: 10),
                Text(
                  'Client: ${project.clientName} (${project.clientEmail})${project.clientPhone != null && project.clientPhone!.isNotEmpty ? ' • ${project.clientPhone}' : ''}',
                  style: const TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                ),
                const SizedBox(height: 2),
                Text(
                  'Assigned Staff: ${project.assignedStaffName ?? 'Unassigned'}',
                  style: const TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    Chip(label: Text(project.pcbSpecs.layers)),
                    Chip(label: Text('${project.pcbSpecs.dimensionsMm} mm')),
                    Chip(label: Text('${project.pcbSpecs.thicknessMm} mm thick')),
                    Chip(label: Text('Qty ${project.pcbSpecs.quantity}')),
                    Chip(label: Text(project.pcbSpecs.surfaceFinish)),
                    Chip(label: Text('Mask: ${project.pcbSpecs.solderMask}')),
                    Chip(label: Text(project.pcbSpecs.urgency)),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (project.quotedAmount != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Quote: ${project.currency ?? 'INR'} ${project.quotedAmount!.toStringAsFixed(0)} • ETA ${project.estimatedDays ?? 7} days',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Status: ${(project.quoteStatus ?? 'pending').replaceAll('_', ' ')}',
                    style: const TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                  ),
                  if (widget.currentUser.role == 'client' &&
                      project.quoteStatus != 'accepted') ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        FilledButton(
                          onPressed: () => _pcb.updateQuoteStatus(
                            project: project,
                            quoteStatus: 'accepted',
                            actorName: widget.currentUser.name,
                          ),
                          child: const Text('Accept Quote'),
                        ),
                        const SizedBox(width: 8),
                        OutlinedButton(
                          onPressed: () => _pcb.updateQuoteStatus(
                            project: project,
                            quoteStatus: 'revision_requested',
                            actorName: widget.currentUser.name,
                          ),
                          child: const Text('Request Revision'),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ),
        if (_canEditEngineering) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Update Project Stage',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: stages.contains(_nextStage)
                        ? _nextStage
                        : project.stage,
                    items: stages
                        .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _nextStage = v);
                    },
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _stageNoteCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Progress Note',
                    ),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            setState(() => _busy = true);
                            try {
                              await _pcb.updateProjectStage(
                                project: project,
                                nextStage: _nextStage,
                                note: _stageNoteCtrl.text,
                                staffName: widget.currentUser.name,
                              );
                              _stageNoteCtrl.clear();
                            } finally {
                              if (mounted) setState(() => _busy = false);
                            }
                          },
                    child: const Text('Publish Stage Update'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Design Project Stages',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (int i = 0; i < stages.length; i++)
                        Chip(
                          label: Text('${i + 1}. ${stages[i]}'),
                          onDeleted: stages.length > 1
                              ? () => _pcb.updateProjectStagesList(
                                    project: project,
                                    stages: [
                                      for (int j = 0; j < stages.length; j++)
                                        if (j != i) stages[j],
                                    ],
                                  )
                              : null,
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _newStageCtrl,
                          decoration: const InputDecoration(
                            hintText: 'Add custom stage...',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: () {
                          final txt = _newStageCtrl.text.trim();
                          if (txt.isEmpty || stages.contains(txt)) return;
                          _newStageCtrl.clear();
                          _pcb.updateProjectStagesList(
                            project: project,
                            stages: [...stages, txt],
                          );
                        },
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 12),
        const Text(
          'Stage History',
          style: TextStyle(fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 8),
        for (final h in project.stageHistory.reversed)
          Card(
            child: ListTile(
              title: Text(h.stage, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
              subtitle: Text('${h.note}\n${h.updatedBy}'),
              isThreeLine: true,
            ),
          ),
      ],
    );
  }

  Widget _buildDfmShippingTab(PcbProject project) {
    final dfm = project.dfmChecklist.isNotEmpty
        ? project.dfmChecklist
        : kDefaultDfmChecklist;
    final ship = project.shippingInfo;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'DFM Verification (${dfm.where((d) => d.checked).length}/${dfm.length})',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                for (final item in dfm)
                  CheckboxListTile(
                    value: item.checked,
                    contentPadding: EdgeInsets.zero,
                    title: Text(item.label, style: const TextStyle(fontSize: 13)),
                    subtitle: item.checkedBy != null
                        ? Text('Verified by ${item.checkedBy}',
                            style: const TextStyle(fontSize: 11))
                        : null,
                    onChanged: _canEditEngineering
                        ? (v) {
                            final next = dfm
                                .map((d) => d.id == item.id
                                    ? DfmChecklistItem(
                                        id: d.id,
                                        label: d.label,
                                        checked: v ?? false,
                                        checkedBy: (v ?? false)
                                            ? widget.currentUser.name
                                            : null,
                                        checkedAt: (v ?? false)
                                            ? DateTime.now()
                                                .millisecondsSinceEpoch
                                            : null,
                                      )
                                    : d)
                                .toList();
                            _pcb.updateDfmChecklist(
                              projectId: project.id,
                              checklist: next,
                            );
                          }
                        : null,
                  ),
                if (_canEditEngineering) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _newCheckCtrl,
                          decoration: const InputDecoration(
                            hintText: 'Add checklist item...',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: () {
                          final txt = _newCheckCtrl.text.trim();
                          if (txt.isEmpty) return;
                          _newCheckCtrl.clear();
                          _pcb.updateDfmChecklist(
                            projectId: project.id,
                            checklist: [
                              ...dfm,
                              DfmChecklistItem(
                                id: 'dfm-${DateTime.now().millisecondsSinceEpoch}',
                                label: txt,
                                checked: false,
                              ),
                            ],
                          );
                        },
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Shipping & Delivery Tracking',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                if (ship != null) ...[
                  Text('${ship.courier} • ${ship.trackingNumber} (${ship.status})'),
                  if (ship.trackingUrl != null)
                    TextButton.icon(
                      onPressed: () => launchUrl(Uri.parse(ship.trackingUrl!)),
                      icon: const Icon(Icons.open_in_new, size: 16),
                      label: const Text('Track Package'),
                    ),
                ] else
                  const Text(
                    'No shipment tracking added yet.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                  ),
                if (_canEditEngineering) ...[
                  const Divider(height: 24),
                  TextField(
                    controller: _courierCtrl,
                    decoration: const InputDecoration(labelText: 'Courier'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _trackingCtrl,
                    decoration:
                        const InputDecoration(labelText: 'Tracking Number'),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _shipStatus,
                    items: const [
                      DropdownMenuItem(value: 'preparing', child: Text('Preparing')),
                      DropdownMenuItem(value: 'shipped', child: Text('Shipped')),
                      DropdownMenuItem(value: 'delivered', child: Text('Delivered')),
                    ],
                    onChanged: (v) {
                      if (v != null) setState(() => _shipStatus = v);
                    },
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _trackUrlCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Tracking URL (optional)',
                    ),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: () async {
                      if (_courierCtrl.text.trim().isEmpty ||
                          _trackingCtrl.text.trim().isEmpty) {
                        return;
                      }
                      await _pcb.updateShippingInfo(
                        project: project,
                        shippingInfo: ShippingInfo(
                          courier: _courierCtrl.text.trim(),
                          trackingNumber: _trackingCtrl.text.trim(),
                          trackingUrl: _trackUrlCtrl.text.trim().isNotEmpty
                              ? _trackUrlCtrl.text.trim()
                              : null,
                          status: _shipStatus,
                          updatedBy: widget.currentUser.name,
                          updatedAt: DateTime.now().millisecondsSinceEpoch,
                        ),
                      );
                    },
                    child: const Text('Save Tracking'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildPhotosTab(PcbProject project) {
    return Column(
      children: [
        if (_canEditEngineering)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                icon: const Icon(Icons.add_a_photo_outlined),
                label: const Text('Upload PCB Render / Photo'),
                onPressed: () async {
                  final picked = await _picker.pickImage(
                    source: ImageSource.gallery,
                    maxWidth: 1200,
                    imageQuality: 72,
                  );
                  if (picked == null) return;
                  final bytes = await picked.readAsBytes();
                  await _pcb.uploadProjectImageBytes(
                    project: project,
                    bytes: bytes,
                    caption: 'Uploaded from mobile (${project.stage})',
                    stage: project.stage,
                    uploader: widget.currentUser,
                  );
                },
              ),
            ),
          ),
        Expanded(
          child: StreamBuilder<List<ProjectImage>>(
            stream: _pcb.streamProjectImages(project.id),
            builder: (_, snap) {
              final imgs = snap.data ?? const [];
              if (imgs.isEmpty) {
                return const Center(child: Text('No project images uploaded yet.'));
              }
              return ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: imgs.length,
                itemBuilder: (_, i) {
                  final img = imgs[i];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _SmartImage(url: img.url),
                        ListTile(
                          title: Text(img.caption),
                          subtitle: Text('${img.stage} • ${img.uploadedByName}'),
                        ),
                      ],
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildChatTab(PcbProject project) {
    final role = widget.currentUser.role;
    final channels = role == 'client'
        ? const [
            ('staff_client', 'Staff Chat'),
            ('client_admin', 'Admin Chat'),
            ('group', 'Group Chat'),
          ]
        : role == 'staff'
            ? const [
                ('staff_client', 'Client Chat'),
                ('staff_admin', 'Admin Chat'),
                ('group', 'Group Chat'),
              ]
            : const [
                ('group', 'Group Chat'),
                ('client_admin', 'Client Chat'),
                ('staff_admin', 'Staff Chat'),
                ('staff_client', 'Staff ↔ Client'),
              ];

    final isReadOnlyOversight =
        role == 'admin' && _activeChannel == 'staff_client';

    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
          child: Row(
            children: [
              for (final ch in channels)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(ch.$2),
                    selected: _activeChannel == ch.$1,
                    onSelected: (_) => setState(() => _activeChannel = ch.$1),
                  ),
                ),
            ],
          ),
        ),
        if (isReadOnlyOversight)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            color: const Color(0xFFECFDF5),
            child: Text(
              'Admin Oversight (Read-only): ${project.clientName} ↔ ${project.assignedStaffName ?? 'Unassigned'}',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Color(0xFF065F46),
              ),
            ),
          ),
        Expanded(
          child: StreamBuilder<List<ProjectMessage>>(
            stream: _pcb.streamProjectMessages(
              project.id,
              channel: _activeChannel,
            ),
            builder: (_, snap) {
              final msgs = snap.data ?? const [];
              if (msgs.isEmpty) {
                return const Center(
                  child: Text('Start chatting with your engineering team.'),
                );
              }
              return ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: msgs.length,
                itemBuilder: (_, i) {
                  final m = msgs[i];
                  final mine = m.senderUid == widget.currentUser.uid;
                  return Align(
                    alignment:
                        mine ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(10),
                      constraints: const BoxConstraints(maxWidth: 290),
                      decoration: BoxDecoration(
                        color: mine
                            ? const Color(0xFFECFDF5)
                            : Colors.white,
                        border: Border.all(color: const Color(0xFFE4E4E7)),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${m.senderName} (${m.senderRole})',
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF52525B),
                            ),
                          ),
                          if (m.imageUrl != null) ...[
                            const SizedBox(height: 6),
                            _SmartImage(url: m.imageUrl!),
                          ],
                          const SizedBox(height: 4),
                          Text(m.text, style: const TextStyle(fontSize: 13)),
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
        if (isReadOnlyOversight)
          const SafeArea(
            top: false,
            child: Padding(
              padding: EdgeInsets.all(12),
              child: Text(
                'Private Staff ↔ Client chat is read-only for Admin. Switch to Group, Client, or Staff tab to reply.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
              ),
            ),
          )
        else
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Row(
              children: [
                IconButton(
                  icon: const Icon(Icons.image_outlined),
                  onPressed: () async {
                    final picked = await _picker.pickImage(
                      source: ImageSource.gallery,
                      maxWidth: 1024,
                      imageQuality: 70,
                    );
                    if (picked == null) return;
                    final bytes = await picked.readAsBytes();
                    await _pcb.sendProjectMessage(
                      project: project,
                      sender: widget.currentUser,
                      text: _msgCtrl.text,
                      channel: _activeChannel,
                      imageBytes: bytes,
                    );
                    _msgCtrl.clear();
                  },
                ),
                Expanded(
                  child: TextField(
                    controller: _msgCtrl,
                    decoration: const InputDecoration(
                      hintText: 'Write a message...',
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  onPressed: () async {
                    final text = _msgCtrl.text;
                    if (text.trim().isEmpty) return;
                    _msgCtrl.clear();
                    await _pcb.sendProjectMessage(
                      project: project,
                      sender: widget.currentUser,
                      text: text,
                      channel: _activeChannel,
                    );
                  },
                  icon: const Icon(Icons.send),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCallsTab(PcbProject project) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        FilledButton.icon(
          icon: const Icon(Icons.groups_outlined),
          label: const Text('Start 1-on-1 or Group Call'),
          onPressed: () => showTeamCallSheet(
            context: context,
            currentUser: widget.currentUser,
            allUsers: widget.allUsers,
            project: project,
          ),
        ),
        const SizedBox(height: 16),
        const Text('Call History', style: TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        StreamBuilder<List<CallSession>>(
          stream: _webrtc.streamProjectCalls(project.id),
          builder: (_, snap) {
            final calls = snap.data ?? const [];
            if (calls.isEmpty) {
              return const Text(
                'No calls logged yet.',
                style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
              );
            }
            return Column(
              children: calls
                  .map(
                    (c) => Card(
                      child: ListTile(
                        leading: Icon(
                          c.callType == 'video' ? Icons.videocam : Icons.call,
                        ),
                        title: Text('${c.callerName} → ${c.calleeName}'),
                        subtitle: Text('${c.status} • ${c.durationSec ?? 0}s'),
                        trailing: c.recordingUrl != null
                            ? IconButton(
                                tooltip: 'Open Recording',
                                icon: const Icon(
                                  Icons.play_circle_outline,
                                  color: Color(0xFF059669),
                                ),
                                onPressed: () =>
                                    launchUrl(Uri.parse(c.recordingUrl!)),
                              )
                            : null,
                      ),
                    ),
                  )
                  .toList(),
            );
          },
        ),
        const SizedBox(height: 16),
        const Text(
          'Scheduled Meetings',
          style: TextStyle(fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 8),
        StreamBuilder<List<ProjectMeeting>>(
          stream: _pcb.streamProjectMeetings(project.id),
          builder: (_, snap) {
            final meetings = snap.data ?? const [];
            if (meetings.isEmpty) {
              return const Text(
                'No scheduled meetings yet.',
                style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
              );
            }
            return Column(
              children: meetings
                  .map(
                    (m) => Card(
                      child: ListTile(
                        title: Text(m.title),
                        subtitle: Text(
                          '${DateTime.fromMillisecondsSinceEpoch(m.scheduledFor).toLocal()} • ${m.status}',
                        ),
                      ),
                    ),
                  )
                  .toList(),
            );
          },
        ),
      ],
    );
  }
}

class _SmartImage extends StatelessWidget {
  final String url;

  const _SmartImage({required this.url});

  @override
  Widget build(BuildContext context) {
    if (url.startsWith('data:image')) {
      final comma = url.indexOf(',');
      if (comma > 0) {
        final bytes = base64Decode(url.substring(comma + 1));
        return Image.memory(bytes, fit: BoxFit.cover);
      }
    }
    return Image.network(url, fit: BoxFit.cover);
  }
}
