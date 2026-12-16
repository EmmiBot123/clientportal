import 'dart:convert';

import 'package:file_picker/file_picker.dart';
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

class _ProjectDetailScreenState extends State<ProjectDetailScreen> {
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

  late String _nextStage;
  String _shipStatus = 'preparing';
  bool _busy = false;
  late final Stream<List<ProjectMessage>> _messagesStream;
  List<ProjectMessage> _cachedMessages = const [];

  @override
  void initState() {
    super.initState();
    _messagesStream = _pcb
        .streamProjectMessages(widget.initialProject.id, channel: 'group')
        .asBroadcastStream();
    _nextStage = widget.initialProject.stage;
    _courierCtrl.text = widget.initialProject.shippingInfo?.courier ?? '';
    _trackingCtrl.text =
        widget.initialProject.shippingInfo?.trackingNumber ?? '';
    _trackUrlCtrl.text = widget.initialProject.shippingInfo?.trackingUrl ?? '';
    _shipStatus = widget.initialProject.shippingInfo?.status ?? 'preparing';
  }

  @override
  void dispose() {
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
        final project =
            (projSnap.data ?? const []).cast<PcbProject?>().firstWhere(
              (p) => p?.id == widget.initialProject.id,
              orElse: () => widget.initialProject,
            ) ??
            widget.initialProject;

        final showDfm = project.showDfmAndShipping;
        final tabCount = showDfm ? 5 : 4;

        return DefaultTabController(
          key: ValueKey('tabs_${project.id}_$showDfm'),
          length: tabCount,
          initialIndex: widget.initialTabIndex.clamp(0, tabCount - 1),
          child: Scaffold(
            appBar: AppBar(
              title: Hero(
                tag: 'project_title_${project.id}',
                child: Material(
                  type: MaterialType.transparency,
                  child: Text(
                    project.title,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Color(0xFF0F172A),
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                    ),
                  ),
                ),
              ),
              actions: [
                if (_canEditEngineering)
                  IconButton(
                    tooltip: showDfm
                        ? 'Hide DFM & Shipping section'
                        : 'Show DFM & Shipping section',
                    icon: Icon(
                      showDfm ? Icons.fact_check : Icons.fact_check_outlined,
                      color: showDfm ? const Color(0xFF059669) : null,
                    ),
                    onPressed: () async {
                      final messenger = ScaffoldMessenger.of(context);
                      await _pcb.toggleDfmAndShipping(
                        projectId: project.id,
                        show: !showDfm,
                      );
                      if (mounted) {
                        messenger.showSnackBar(
                          SnackBar(
                            content: Text(
                              !showDfm
                                  ? 'DFM & Shipping section is now visible.'
                                  : 'DFM & Shipping section hidden.',
                            ),
                          ),
                        );
                      }
                    },
                  ),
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
                if (widget.currentUser.role == 'admin')
                  PopupMenuButton<String>(
                    tooltip: 'Project options',
                    icon: const Icon(Icons.more_vert_rounded),
                    onSelected: (action) async {
                      if (action != 'delete') return;
                      final nav = Navigator.of(context);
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
                            'Permanently delete "${project.title}"? This cannot be undone.',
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
                        await _pcb.deleteProjectByAdmin(project.id);
                        if (mounted) nav.pop();
                      }
                    },
                    itemBuilder: (_) => const [
                      PopupMenuItem(
                        value: 'delete',
                        child: Row(
                          children: [
                            Icon(
                              Icons.delete_outline_rounded,
                              size: 18,
                              color: Color(0xFFDC2626),
                            ),
                            SizedBox(width: 10),
                            Text(
                              'Delete Project',
                              style: TextStyle(color: Color(0xFFDC2626)),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
              ],
              bottom: TabBar(
                isScrollable: true,
                tabs: [
                  const Tab(text: 'Chat'),
                  const Tab(text: 'Stages'),
                  const Tab(text: 'Calls'),
                  const Tab(text: 'Gerber'),
                  if (showDfm) const Tab(text: 'DFM & Ship'),
                ],
              ),
            ),
            body: TabBarView(
              children: [
                _KeepAliveTab(child: _buildChatTab(project)),
                _KeepAliveTab(child: _buildStagesTab(project)),
                _KeepAliveTab(child: _buildCallsTab(project)),
                _KeepAliveTab(child: _buildPhotosTab(project)),
                if (showDfm)
                  _KeepAliveTab(child: _buildDfmShippingTab(project)),
              ],
            ),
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
    final isDone = project.stage == 'Completed';
    final dims = project.pcbSpecs.dimensionsMm.trim();
    final hasDims = dims.isNotEmpty && dims.toUpperCase() != 'N/A';

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 36),
      children: [
        // 1. Overview & Specs Card
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFE2E8F0)),
            boxShadow: const [
              BoxShadow(
                color: Color(0x0A0F172A),
                blurRadius: 16,
                offset: Offset(0, 6),
              ),
            ],
          ),
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4.5,
                    ),
                    decoration: BoxDecoration(
                      color: isDone
                          ? const Color(0xFFECFDF5)
                          : const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      project.stage.toUpperCase(),
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.9,
                        color: isDone
                            ? const Color(0xFF065F46)
                            : const Color(0xFF0F172A),
                      ),
                    ),
                  ),
                  Text(
                    '$pct%',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF059669),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: pct / 100,
                  minHeight: 5,
                  backgroundColor: const Color(0xFFEEF1F6),
                  valueColor: const AlwaysStoppedAnimation<Color>(
                    Color(0xFF059669),
                  ),
                ),
              ),
              if (project.description.trim().isNotEmpty) ...[
                const SizedBox(height: 14),
                Text(
                  project.description.trim(),
                  style: const TextStyle(
                    fontSize: 13.5,
                    height: 1.45,
                    color: Color(0xFF475569),
                  ),
                ),
              ],
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: _MiniMetaItem(
                        label: 'CLIENT',
                        value: project.clientName.isNotEmpty
                            ? project.clientName
                            : 'Client',
                      ),
                    ),
                    Container(
                      width: 1,
                      height: 26,
                      color: const Color(0xFFE2E8F0),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _MiniMetaItem(
                        label: 'ENGINEER',
                        value: project.assignedStaffName ?? 'Unassigned',
                      ),
                    ),
                  ],
                ),
              ),
              ...() {
                final specEntries = <(String, String)>[
                  if (project.pcbSpecs.layers.trim().isNotEmpty)
                    ('Layers', project.pcbSpecs.layers.trim()),
                  if (hasDims) ('Dimensions', '$dims mm'),
                  if (project.pcbSpecs.thicknessMm.trim().isNotEmpty)
                    ('Thickness', project.pcbSpecs.thicknessMm.trim()),
                  if (project.pcbSpecs.quantity > 0)
                    ('Quantity', '${project.pcbSpecs.quantity}'),
                  if (project.pcbSpecs.surfaceFinish.trim().isNotEmpty)
                    ('Surface Finish', project.pcbSpecs.surfaceFinish.trim()),
                  if (project.pcbSpecs.solderMask.trim().isNotEmpty)
                    ('Solder Mask', project.pcbSpecs.solderMask.trim()),
                  if (project.pcbSpecs.urgency.trim().isNotEmpty)
                    ('Urgency', project.pcbSpecs.urgency.trim()),
                  for (final cf in project.customFields)
                    if ((cf['label'] ?? '').isNotEmpty &&
                        (cf['value'] ?? '').isNotEmpty)
                      (cf['label']!, cf['value']!),
                ];

                if (specEntries.isEmpty && !_canEditEngineering) {
                  return const <Widget>[];
                }

                return <Widget>[
                  if (specEntries.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Container(
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: Column(
                        children: [
                          for (var i = 0; i < specEntries.length; i++) ...[
                            if (i > 0)
                              const Divider(
                                height: 1,
                                color: Color(0xFFE2E8F0),
                              ),
                            _SpecRow(
                              label: specEntries[i].$1,
                              value: specEntries[i].$2,
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                  if (_canEditEngineering) ...[
                    const SizedBox(height: 10),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () => _openEditSpecsSheet(project),
                        style: TextButton.styleFrom(
                          foregroundColor: const Color(0xFF0F172A),
                          backgroundColor: const Color(0xFFF1F5F9),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          visualDensity: VisualDensity.compact,
                        ),
                        icon: Icon(
                          specEntries.isEmpty
                              ? Icons.add_rounded
                              : Icons.edit_outlined,
                          size: 15,
                        ),
                        label: Text(
                          specEntries.isEmpty
                              ? 'Add Board Specs'
                              : 'Edit Board Specs',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ],
                ];
              }(),
            ],
          ),
        ),

        if (project.quotedAmount != null) ...[
          const SizedBox(height: 14),
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'ESTIMATED QUOTE',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.1,
                    color: Color(0xFF94A3B8),
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '${project.currency ?? 'INR'} ${project.quotedAmount!.toStringAsFixed(0)}',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.4,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFECFDF5),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '${project.estimatedDays ?? 7} DAYS • ${(project.quoteStatus ?? 'pending').replaceAll('_', ' ').toUpperCase()}',
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF065F46),
                        ),
                      ),
                    ),
                  ],
                ),
                if (widget.currentUser.role == 'client' &&
                    project.quoteStatus != 'accepted') ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton(
                          onPressed: () => _pcb.updateQuoteStatus(
                            project: project,
                            quoteStatus: 'accepted',
                            actorName: widget.currentUser.name,
                          ),
                          child: const Text('Accept Quote'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => _pcb.updateQuoteStatus(
                            project: project,
                            quoteStatus: 'revision_requested',
                            actorName: widget.currentUser.name,
                          ),
                          child: const Text('Request Revision'),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],

        if (_canEditEngineering) ...[
          const SizedBox(height: 14),
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'UPDATE STAGE',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.1,
                    color: Color(0xFF94A3B8),
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final s in stages)
                      GestureDetector(
                        onTap: () => setState(() => _nextStage = s),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color:
                                (stages.contains(_nextStage)
                                        ? _nextStage
                                        : project.stage) ==
                                    s
                                ? const Color(0xFF0F172A)
                                : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color:
                                  (stages.contains(_nextStage)
                                          ? _nextStage
                                          : project.stage) ==
                                      s
                                  ? const Color(0xFF0F172A)
                                  : const Color(0xFFE2E8F0),
                            ),
                          ),
                          child: Text(
                            s,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color:
                                  (stages.contains(_nextStage)
                                          ? _nextStage
                                          : project.stage) ==
                                      s
                                  ? Colors.white
                                  : const Color(0xFF475569),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _stageNoteCtrl,
                  decoration: InputDecoration(
                    hintText: 'Add a short progress note...',
                    hintStyle: const TextStyle(
                      color: Color(0xFF94A3B8),
                      fontSize: 13.5,
                    ),
                    filled: true,
                    fillColor: const Color(0xFFF8FAFC),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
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
                      borderSide: const BorderSide(
                        color: Color(0xFF0F172A),
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          setState(() => _busy = true);
                          try {
                            await _pcb.updateProjectStage(
                              project: project,
                              nextStage: stages.contains(_nextStage)
                                  ? _nextStage
                                  : project.stage,
                              note: _stageNoteCtrl.text,
                              staffName: widget.currentUser.name,
                            );
                            _stageNoteCtrl.clear();
                          } finally {
                            if (mounted) setState(() => _busy = false);
                          }
                        },
                  child: Text(_busy ? 'Publishing...' : 'Publish Update'),
                ),
                const SizedBox(height: 10),
                Center(
                  child: TextButton.icon(
                    onPressed: () => _openCustomizeStagesSheet(project, stages),
                    style: TextButton.styleFrom(
                      foregroundColor: const Color(0xFF64748B),
                      visualDensity: VisualDensity.compact,
                    ),
                    icon: const Icon(Icons.tune_rounded, size: 15),
                    label: const Text(
                      'Customize workflow stages',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],

        const SizedBox(height: 18),
        const Padding(
          padding: EdgeInsets.only(left: 4),
          child: Text(
            'TIMELINE',
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.2,
              color: Color(0xFF64748B),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              for (var i = 0; i < project.stageHistory.length; i++)
                _TimelineItem(
                  entry: project.stageHistory.reversed.toList()[i],
                  isFirst: i == 0,
                  isLast: i == project.stageHistory.length - 1,
                ),
            ],
          ),
        ),
      ],
    );
  }

  void _openEditSpecsSheet(PcbProject project) {
    final layersCtrl = TextEditingController(text: project.pcbSpecs.layers);
    final dimCtrl = TextEditingController(
      text: project.pcbSpecs.dimensionsMm.toUpperCase() == 'N/A'
          ? ''
          : project.pcbSpecs.dimensionsMm,
    );
    final thickCtrl = TextEditingController(text: project.pcbSpecs.thicknessMm);
    final qtyCtrl = TextEditingController(
      text: project.pcbSpecs.quantity > 0 ? '${project.pcbSpecs.quantity}' : '',
    );
    final finishCtrl = TextEditingController(
      text: project.pcbSpecs.surfaceFinish,
    );
    final maskCtrl = TextEditingController(text: project.pcbSpecs.solderMask);
    final urgencyCtrl = TextEditingController(text: project.pcbSpecs.urgency);

    InputDecoration specDeco(String label, String hint) => InputDecoration(
      labelText: label,
      hintText: hint,
      labelStyle: const TextStyle(color: Color(0xFF64748B), fontSize: 13),
      hintStyle: const TextStyle(color: Color(0xFFCBD5E1), fontSize: 13.5),
      filled: true,
      fillColor: const Color(0xFFF8FAFC),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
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

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SingleChildScrollView(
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
                    'Board Specifications',
                    style: TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: () => Navigator.pop(ctx),
                  icon: const Icon(Icons.close_rounded, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: layersCtrl,
              decoration: specDeco('Layers', 'e.g. 4 Layers (2oz Copper)'),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: dimCtrl,
                    decoration: specDeco('Dimensions (mm)', 'e.g. 100x80'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: thickCtrl,
                    decoration: specDeco('Thickness', 'e.g. 1.6 mm'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: qtyCtrl,
                    keyboardType: TextInputType.number,
                    decoration: specDeco('Quantity', 'e.g. 10'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: urgencyCtrl,
                    decoration: specDeco('Urgency', 'e.g. Standard / Express'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            TextField(
              controller: finishCtrl,
              decoration: specDeco('Surface Finish', 'e.g. ENIG (Gold)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: maskCtrl,
              decoration: specDeco('Solder Mask', 'e.g. Matte Black / Green'),
            ),
            const SizedBox(height: 16),
            FilledButton(
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: () async {
                final nav = Navigator.of(ctx);
                await _pcb.updateProjectSpecs(
                  projectId: project.id,
                  specs: PcbSpecs(
                    layers: layersCtrl.text.trim(),
                    dimensionsMm: dimCtrl.text.trim(),
                    thicknessMm: thickCtrl.text.trim(),
                    surfaceFinish: finishCtrl.text.trim(),
                    solderMask: maskCtrl.text.trim(),
                    quantity: int.tryParse(qtyCtrl.text.trim()) ?? 0,
                    urgency: urgencyCtrl.text.trim(),
                  ),
                );
                if (ctx.mounted) nav.pop();
              },
              child: const Text(
                'Save Specs',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _openCustomizeStagesSheet(
    PcbProject project,
    List<String> initialStages,
  ) {
    var localStages = List<String>.from(initialStages);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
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
              const Text(
                'Workflow Stages',
                style: TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.4,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (int i = 0; i < localStages.length; i++)
                    Container(
                      padding: const EdgeInsets.fromLTRB(12, 6, 8, 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            '${i + 1}. ${localStages[i]}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          if (localStages.length > 1) ...[
                            const SizedBox(width: 5),
                            GestureDetector(
                              onTap: () async {
                                final next = [
                                  for (int j = 0; j < localStages.length; j++)
                                    if (j != i) localStages[j],
                                ];
                                setSheetState(() => localStages = next);
                                await _pcb.updateProjectStagesList(
                                  project: project,
                                  stages: next,
                                );
                              },
                              child: const Icon(
                                Icons.close_rounded,
                                size: 15,
                                color: Color(0xFF94A3B8),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _newStageCtrl,
                      decoration: InputDecoration(
                        hintText: 'Add custom stage...',
                        hintStyle: const TextStyle(
                          color: Color(0xFF94A3B8),
                          fontSize: 13.5,
                        ),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(
                            color: Color(0xFFE2E8F0),
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(
                            color: Color(0xFFE2E8F0),
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 46),
                      padding: const EdgeInsets.symmetric(horizontal: 18),
                    ),
                    onPressed: () async {
                      final txt = _newStageCtrl.text.trim();
                      if (txt.isEmpty || localStages.contains(txt)) return;
                      _newStageCtrl.clear();
                      final next = [...localStages, txt];
                      setSheetState(() => localStages = next);
                      await _pcb.updateProjectStagesList(
                        project: project,
                        stages: next,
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
                    title: Text(
                      item.label,
                      style: const TextStyle(fontSize: 13),
                    ),
                    subtitle: item.checkedBy != null
                        ? Text(
                            'Verified by ${item.checkedBy}',
                            style: const TextStyle(fontSize: 11),
                          )
                        : null,
                    onChanged: _canEditEngineering
                        ? (v) {
                            final next = dfm
                                .map(
                                  (d) => d.id == item.id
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
                                      : d,
                                )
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
                  Text(
                    '${ship.courier} • ${ship.trackingNumber} (${ship.status})',
                  ),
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
                    decoration: const InputDecoration(
                      labelText: 'Tracking Number',
                    ),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _shipStatus,
                    items: const [
                      DropdownMenuItem(
                        value: 'preparing',
                        child: Text('Preparing'),
                      ),
                      DropdownMenuItem(
                        value: 'shipped',
                        child: Text('Shipped'),
                      ),
                      DropdownMenuItem(
                        value: 'delivered',
                        child: Text('Delivered'),
                      ),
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

  void _openPhotoLightbox(ProjectImage img) {
    _openImageZoomLightbox(img.url, caption: img.caption);
  }

  void _openImageZoomLightbox(String url, {String? caption}) {
    showDialog<void>(
      context: context,
      barrierColor: Colors.black.withValues(alpha: 0.94),
      builder: (ctx) => Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: EdgeInsets.zero,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Positioned.fill(
              child: InteractiveViewer(
                minScale: 0.5,
                maxScale: 6.0,
                child: Center(
                  child: _SmartImage(url: url, fit: BoxFit.contain),
                ),
              ),
            ),
            Positioned(
              top: MediaQuery.of(ctx).padding.top + 10,
              right: 12,
              child: IconButton.filled(
                style: IconButton.styleFrom(
                  backgroundColor: Colors.black.withValues(alpha: 0.65),
                  foregroundColor: Colors.white,
                ),
                onPressed: () => Navigator.pop(ctx),
                icon: const Icon(Icons.close_rounded),
              ),
            ),
            if (caption != null && caption.trim().isNotEmpty)
              Positioned(
                bottom: MediaQuery.of(ctx).padding.bottom + 14,
                left: 16,
                right: 16,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Text(
                    caption,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildPhotosTab(PcbProject project) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
          child: Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF0F172A),
                    foregroundColor: Colors.white,
                    minimumSize: const Size(0, 46),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  icon: const Icon(Icons.upload_file_rounded, size: 18),
                  label: const Text('Upload Gerber'),
                  onPressed: () async {
                    final res = await FilePicker.platform.pickFiles(
                      type: FileType.custom,
                      allowedExtensions: const [
                        'zip',
                        'gbr',
                        'ger',
                        'gtl',
                        'gbl',
                        'gts',
                        'gbs',
                        'gto',
                        'gbo',
                        'gm1',
                        'gko',
                        'drl',
                        'kicad_pcb',
                        'brd',
                        'sch',
                        'pcb',
                        'csv',
                        'pdf',
                        'txt',
                        'png',
                        'jpg',
                        'jpeg',
                        'webp',
                      ],
                      withData: true,
                    );
                    final file = res?.files.singleOrNull;
                    final bytes = file?.bytes;
                    if (file == null || bytes == null) return;
                    final ok = await _pcb.uploadProjectAttachmentBytes(
                      project: project,
                      fileName: file.name,
                      bytes: bytes,
                      uploader: widget.currentUser,
                    );
                    if (!mounted) return;
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          ok
                              ? 'Uploaded ${file.name}'
                              : 'File too large (max ~280 KB for direct upload; use ZIP).',
                        ),
                      ),
                    );
                  },
                ),
              ),
              if (_canEditEngineering) ...[
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(0, 46),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  icon: const Icon(
                    Icons.add_photo_alternate_outlined,
                    size: 18,
                  ),
                  label: const Text('Render'),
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
              ],
            ],
          ),
        ),
        if (project.attachments.isNotEmpty)
          Container(
            margin: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'PCB Layouts & Gerber Files (${project.attachments.length})',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0F172A),
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final att in project.attachments)
                      ActionChip(
                        avatar: const Icon(
                          Icons.insert_drive_file_outlined,
                          size: 16,
                          color: Color(0xFF059669),
                        ),
                        label: Text(
                          att.name,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        onPressed: () {
                          final uri = Uri.tryParse(att.url);
                          if (uri != null &&
                              (uri.scheme == 'http' || uri.scheme == 'https')) {
                            launchUrl(
                              uri,
                              mode: LaunchMode.externalApplication,
                            );
                          }
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
        Expanded(
          child: StreamBuilder<List<ProjectImage>>(
            stream: _pcb.streamProjectImages(project.id),
            builder: (_, snap) {
              final imgs = snap.data ?? const [];
              if (imgs.isEmpty) {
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
                            Icons.photo_library_outlined,
                            size: 24,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'No photos yet',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF0F172A),
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'PCB renders and fabrication photos will appear here.',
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
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
                itemCount: imgs.length,
                itemBuilder: (_, i) {
                  final img = imgs[i];
                  return Container(
                    margin: const EdgeInsets.only(bottom: 14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x0A0F172A),
                          blurRadius: 16,
                          offset: Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        GestureDetector(
                          onTap: () => _openPhotoLightbox(img),
                          child: ClipRRect(
                            borderRadius: const BorderRadius.vertical(
                              top: Radius.circular(21),
                            ),
                            child: AspectRatio(
                              aspectRatio: 16 / 10,
                              child: _SmartImage(url: img.url),
                            ),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFF1F5F9),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      img.stage.toUpperCase(),
                                      style: const TextStyle(
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.7,
                                        color: Color(0xFF334155),
                                      ),
                                    ),
                                  ),
                                  Text(
                                    _formatDateTimeShort(img.createdAt),
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF94A3B8),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                img.caption,
                                style: const TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: -0.2,
                                  color: Color(0xFF0F172A),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'by ${img.uploadedByName}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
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
      ],
    );
  }

  String _formatChatTime(int epochMs) {
    final d = DateTime.fromMillisecondsSinceEpoch(epochMs);
    final hour = d.hour == 0 ? 12 : (d.hour > 12 ? d.hour - 12 : d.hour);
    final min = d.minute.toString().padLeft(2, '0');
    final ampm = d.hour >= 12 ? 'PM' : 'AM';
    return '$hour:$min $ampm';
  }

  String _formatChatDay(int epochMs) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final d = DateTime.fromMillisecondsSinceEpoch(epochMs);
    final msgDay = DateTime(d.year, d.month, d.day);
    final diff = today.difference(msgDay).inDays;
    if (diff == 0) return 'Today';
    if (diff == 1) return 'Yesterday';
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

  Widget _buildChatTab(PcbProject project) {
    return Column(
      children: [
        Expanded(
          child: Container(
            color: const Color(0xFFF2F4F7),
            child: StreamBuilder<List<ProjectMessage>>(
              stream: _messagesStream,
              initialData: _cachedMessages,
              builder: (_, snap) {
                final msgs = snap.data ?? _cachedMessages;
                if (snap.hasData) {
                  _cachedMessages = snap.data!;
                }
                if (msgs.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: const EdgeInsets.all(32),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 52,
                            height: 52,
                            decoration: BoxDecoration(
                              color: Colors.white,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: const Color(0xFFE2E8F0),
                              ),
                            ),
                            child: const Icon(
                              Icons.chat_bubble_outline_rounded,
                              size: 22,
                              color: Color(0xFF94A3B8),
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Group Chat',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Message Client, Admin & Staff here.',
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
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                  itemCount: msgs.length,
                  itemBuilder: (_, i) {
                    final m = msgs[i];
                    final mine = m.senderUid == widget.currentUser.uid;
                    final prev = i > 0 ? msgs[i - 1] : null;
                    final showDayPill =
                        prev == null ||
                        _formatChatDay(prev.createdAt) !=
                            _formatChatDay(m.createdAt);
                    final showSender =
                        !mine &&
                        (prev == null ||
                            prev.senderUid != m.senderUid ||
                            showDayPill);

                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (showDayPill)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Center(
                              child: Text(
                                _formatChatDay(m.createdAt).toUpperCase(),
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 1.1,
                                  color: Color(0xFF94A3B8),
                                ),
                              ),
                            ),
                          ),
                        Align(
                          alignment: mine
                              ? Alignment.centerRight
                              : Alignment.centerLeft,
                          child: Container(
                            margin: EdgeInsets.only(
                              bottom: 6,
                              top: showSender ? 8 : 0,
                            ),
                            padding: const EdgeInsets.fromLTRB(14, 9, 14, 9),
                            constraints: const BoxConstraints(maxWidth: 280),
                            decoration: BoxDecoration(
                              color: mine
                                  ? const Color(0xFF0F172A)
                                  : Colors.white,
                              border: mine
                                  ? null
                                  : Border.all(color: const Color(0xFFE2E8F0)),
                              borderRadius: BorderRadius.only(
                                topLeft: const Radius.circular(20),
                                topRight: const Radius.circular(20),
                                bottomLeft: Radius.circular(mine ? 20 : 6),
                                bottomRight: Radius.circular(mine ? 6 : 20),
                              ),
                            ),
                            child: IntrinsicWidth(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (showSender) ...[
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          m.senderName,
                                          style: const TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w800,
                                            color: Color(0xFF059669),
                                          ),
                                        ),
                                        const SizedBox(width: 5),
                                        Text(
                                          m.senderRole.toUpperCase(),
                                          style: const TextStyle(
                                            fontSize: 9,
                                            fontWeight: FontWeight.w700,
                                            letterSpacing: 0.5,
                                            color: Color(0xFF94A3B8),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 3),
                                  ],
                                  if (m.imageUrl != null) ...[
                                    GestureDetector(
                                      onTap: () =>
                                          _openImageZoomLightbox(m.imageUrl!),
                                      child: ClipRRect(
                                        borderRadius: BorderRadius.circular(12),
                                        child: _SmartImage(url: m.imageUrl!),
                                      ),
                                    ),
                                    if (m.text.trim().isNotEmpty)
                                      const SizedBox(height: 6),
                                  ],
                                  if (m.text.trim().isNotEmpty)
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      crossAxisAlignment:
                                          CrossAxisAlignment.end,
                                      children: [
                                        Flexible(
                                          child: Text(
                                            m.text,
                                            style: TextStyle(
                                              fontSize: 14.5,
                                              height: 1.35,
                                              color: mine
                                                  ? Colors.white
                                                  : const Color(0xFF0F172A),
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Padding(
                                          padding: const EdgeInsets.only(
                                            bottom: 1,
                                          ),
                                          child: Text(
                                            _formatChatTime(m.createdAt),
                                            style: TextStyle(
                                              fontSize: 10,
                                              fontWeight: FontWeight.w500,
                                              color: mine
                                                  ? Colors.white.withValues(
                                                      alpha: 0.55,
                                                    )
                                                  : const Color(0xFF94A3B8),
                                            ),
                                          ),
                                        ),
                                      ],
                                    )
                                  else
                                    Align(
                                      alignment: Alignment.bottomRight,
                                      child: Padding(
                                        padding: const EdgeInsets.only(top: 4),
                                        child: Text(
                                          _formatChatTime(m.createdAt),
                                          style: TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w500,
                                            color: mine
                                                ? Colors.white.withValues(
                                                    alpha: 0.55,
                                                  )
                                                : const Color(0xFF94A3B8),
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    );
                  },
                );
              },
            ),
          ),
        ),
        Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: Color(0xFFE2E8F0))),
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Container(
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: Row(
                        children: [
                          IconButton(
                            tooltip: 'Attach image',
                            icon: const Icon(
                              Icons.image_outlined,
                              size: 20,
                              color: Color(0xFF64748B),
                            ),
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
                                channel: 'group',
                                imageBytes: bytes,
                              );
                              _msgCtrl.clear();
                            },
                          ),
                          Expanded(
                            child: TextField(
                              controller: _msgCtrl,
                              textCapitalization: TextCapitalization.sentences,
                              style: const TextStyle(
                                fontSize: 14,
                                color: Color(0xFF0F172A),
                              ),
                              decoration: const InputDecoration(
                                hintText: 'Message group...',
                                hintStyle: TextStyle(
                                  color: Color(0xFF94A3B8),
                                  fontSize: 14,
                                ),
                                border: InputBorder.none,
                                enabledBorder: InputBorder.none,
                                focusedBorder: InputBorder.none,
                                contentPadding: EdgeInsets.symmetric(
                                  horizontal: 4,
                                  vertical: 11,
                                ),
                                filled: false,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  GestureDetector(
                    onTap: () async {
                      final text = _msgCtrl.text;
                      if (text.trim().isEmpty) return;
                      _msgCtrl.clear();
                      await _pcb.sendProjectMessage(
                        project: project,
                        sender: widget.currentUser,
                        text: text,
                        channel: 'group',
                      );
                    },
                    child: Container(
                      width: 44,
                      height: 44,
                      decoration: const BoxDecoration(
                        color: Color(0xFF0F172A),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.arrow_upward_rounded,
                        color: Colors.white,
                        size: 20,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  String _formatDateTimeShort(int epochMs) {
    final d = DateTime.fromMillisecondsSinceEpoch(epochMs).toLocal();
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
    final hour = d.hour == 0 ? 12 : (d.hour > 12 ? d.hour - 12 : d.hour);
    final min = d.minute.toString().padLeft(2, '0');
    final ampm = d.hour >= 12 ? 'PM' : 'AM';
    return '${months[d.month - 1]} ${d.day} • $hour:$min $ampm';
  }

  String _formatDuration(int? sec) {
    final s = sec ?? 0;
    if (s <= 0) return '0s';
    if (s < 60) return '${s}s';
    final m = s ~/ 60;
    final rem = s % 60;
    return rem == 0 ? '${m}m' : '${m}m ${rem}s';
  }

  Widget _buildCallsTab(PcbProject project) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 36),
      children: [
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFE2E8F0)),
            boxShadow: const [
              BoxShadow(
                color: Color(0x0A0F172A),
                blurRadius: 16,
                offset: Offset(0, 6),
              ),
            ],
          ),
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'INSTANT CALL',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.1,
                  color: Color(0xFF94A3B8),
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Voice, Video or Group Session',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.3,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0F172A),
                  foregroundColor: Colors.white,
                  minimumSize: const Size.fromHeight(48),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                icon: const Icon(Icons.call_rounded, size: 18),
                label: const Text('Start Call'),
                onPressed: () => showTeamCallSheet(
                  context: context,
                  currentUser: widget.currentUser,
                  allUsers: widget.allUsers,
                  project: project,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        const Padding(
          padding: EdgeInsets.only(left: 4),
          child: Text(
            'CALL HISTORY',
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.2,
              color: Color(0xFF64748B),
            ),
          ),
        ),
        const SizedBox(height: 8),
        StreamBuilder<List<CallSession>>(
          stream: _webrtc.streamProjectCalls(project.id),
          builder: (_, snap) {
            final calls = snap.data ?? const [];
            if (calls.isEmpty) {
              return Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: const Center(
                  child: Text(
                    'No calls logged yet.',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF64748B),
                    ),
                  ),
                ),
              );
            }
            return Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  for (var i = 0; i < calls.length; i++) ...[
                    if (i > 0)
                      const Divider(
                        height: 1,
                        indent: 64,
                        endIndent: 16,
                        color: Color(0xFFF1F5F9),
                      ),
                    _buildCallRow(calls[i]),
                  ],
                ],
              ),
            );
          },
        ),
        const SizedBox(height: 20),
        const Padding(
          padding: EdgeInsets.only(left: 4),
          child: Text(
            'SCHEDULED MEETINGS',
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.2,
              color: Color(0xFF64748B),
            ),
          ),
        ),
        const SizedBox(height: 8),
        StreamBuilder<List<ProjectMeeting>>(
          stream: _pcb.streamProjectMeetings(project.id),
          builder: (_, snap) {
            final meetings = snap.data ?? const [];
            if (meetings.isEmpty) {
              return Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: const Center(
                  child: Text(
                    'No scheduled meetings yet.',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF64748B),
                    ),
                  ),
                ),
              );
            }
            return Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  for (var i = 0; i < meetings.length; i++) ...[
                    if (i > 0)
                      const Divider(
                        height: 1,
                        indent: 64,
                        endIndent: 16,
                        color: Color(0xFFF1F5F9),
                      ),
                    _buildMeetingRow(meetings[i]),
                  ],
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  Widget _buildCallRow(CallSession c) {
    final isVideo = c.callType == 'video';
    final isDeclined = c.status == 'declined';
    final bg = isDeclined
        ? const Color(0xFFFEF2F2)
        : (isVideo ? const Color(0xFFECFDF5) : const Color(0xFFF1F5F9));
    final fg = isDeclined
        ? const Color(0xFFDC2626)
        : (isVideo ? const Color(0xFF059669) : const Color(0xFF0F172A));

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
            child: Icon(
              isVideo ? Icons.videocam_outlined : Icons.call_outlined,
              size: 18,
              color: fg,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${c.callerName} → ${c.calleeName}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF0F172A),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${c.status[0].toUpperCase()}${c.status.substring(1)} • ${_formatDuration(c.durationSec)} • ${_formatDateTimeShort(c.createdAt)}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFF64748B),
                  ),
                ),
              ],
            ),
          ),
          if (c.recordingUrl != null) ...[
            const SizedBox(width: 8),
            GestureDetector(
              onTap: () => launchUrl(Uri.parse(c.recordingUrl!)),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFFECFDF5),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.play_arrow_rounded,
                      size: 16,
                      color: Color(0xFF059669),
                    ),
                    SizedBox(width: 2),
                    Text(
                      'Play',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF065F46),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildMeetingRow(ProjectMeeting m) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: const BoxDecoration(
              color: Color(0xFFF1F5F9),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.calendar_today_rounded,
              size: 17,
              color: Color(0xFF0F172A),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  m.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF0F172A),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  _formatDateTimeShort(m.scheduledFor),
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFF64748B),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
            decoration: BoxDecoration(
              color: const Color(0xFFF1F5F9),
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              m.status.toUpperCase(),
              style: const TextStyle(
                fontSize: 9.5,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.6,
                color: Color(0xFF475569),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SmartImage extends StatelessWidget {
  final String url;
  final BoxFit fit;

  const _SmartImage({required this.url, this.fit = BoxFit.cover});

  @override
  Widget build(BuildContext context) {
    if (url.startsWith('data:image')) {
      final comma = url.indexOf(',');
      if (comma > 0) {
        final bytes = base64Decode(url.substring(comma + 1));
        return Image.memory(bytes, fit: fit);
      }
    }
    return Image.network(url, fit: fit);
  }
}

class _MiniMetaItem extends StatelessWidget {
  final String label;
  final String value;

  const _MiniMetaItem({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 9.5,
            fontWeight: FontWeight.w800,
            letterSpacing: 0.9,
            color: Color(0xFF94A3B8),
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 13.5,
            fontWeight: FontWeight.w700,
            color: Color(0xFF0F172A),
          ),
        ),
      ],
    );
  }
}

class _SpecRow extends StatelessWidget {
  final String label;
  final String value;

  const _SpecRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: Color(0xFF64748B),
            ),
          ),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: Color(0xFF0F172A),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TimelineItem extends StatelessWidget {
  final StageHistoryEntry entry;
  final bool isFirst;
  final bool isLast;

  const _TimelineItem({
    required this.entry,
    required this.isFirst,
    required this.isLast,
  });

  @override
  Widget build(BuildContext context) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 22,
            child: Column(
              children: [
                Container(
                  width: 10,
                  height: 10,
                  margin: const EdgeInsets.only(top: 4),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isFirst
                        ? const Color(0xFF059669)
                        : const Color(0xFFCBD5E1),
                  ),
                ),
                if (!isLast)
                  Expanded(
                    child: Container(
                      width: 1.5,
                      margin: const EdgeInsets.symmetric(vertical: 4),
                      color: const Color(0xFFE2E8F0),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: isLast ? 0 : 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    entry.stage,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: isFirst ? FontWeight.w800 : FontWeight.w700,
                      color: const Color(0xFF0F172A),
                    ),
                  ),
                  if (entry.note.trim().isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      entry.note.trim(),
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: Color(0xFF475569),
                        height: 1.35,
                      ),
                    ),
                  ],
                  const SizedBox(height: 3),
                  Text(
                    'by ${entry.updatedBy}',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF94A3B8),
                    ),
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

class _KeepAliveTab extends StatefulWidget {
  final Widget child;

  const _KeepAliveTab({required this.child});

  @override
  State<_KeepAliveTab> createState() => _KeepAliveTabState();
}

class _KeepAliveTabState extends State<_KeepAliveTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}
