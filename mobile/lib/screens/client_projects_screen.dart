import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/pcb_models.dart';
import '../services/pcb_service.dart';
import '../services/webrtc_service.dart';
import 'project_detail_screen.dart';

/// Displays all projects and per-project reports when an Admin taps a Client (or Staff) tile.
class ClientProjectsScreen extends StatelessWidget {
  final AppUser targetUser;
  final AppUser adminUser;
  final List<AppUser> allUsers;

  const ClientProjectsScreen({
    super.key,
    required this.targetUser,
    required this.adminUser,
    required this.allUsers,
  });

  String _formatJoined(int epochMs) {
    final d = DateTime.fromMillisecondsSinceEpoch(epochMs);
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return '${months[d.month - 1]} ${d.day}, ${d.year}';
  }

  @override
  Widget build(BuildContext context) {
    final pcb = PcbService();
    final isStaffOrAdmin =
        targetUser.role == 'staff' || targetUser.role == 'admin';
    final initial =
        targetUser.name.isNotEmpty ? targetUser.name[0].toUpperCase() : '?';

    return Scaffold(
      appBar: AppBar(
        title: Text(
          targetUser.name,
          overflow: TextOverflow.ellipsis,
        ),
      ),
      body: StreamBuilder<List<PcbProject>>(
        stream: pcb.streamProjectsForUser(adminUser),
        builder: (_, snap) {
          final allProjects = snap.data ?? const [];
          final userProjects = allProjects.where((p) {
            if (isStaffOrAdmin) {
              return p.assignedStaffId == targetUser.uid;
            }
            return p.clientId == targetUser.uid;
          }).toList();

          final completed =
              userProjects.where((p) => p.stage == 'Completed').length;
          final activeCount = userProjects.length - completed;
          final totalQuoted = userProjects.fold<double>(
            0,
            (sum, p) => sum + (p.quotedAmount ?? 0),
          );

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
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
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 23,
                          backgroundColor: isStaffOrAdmin
                              ? const Color(0xFF0F172A)
                              : const Color(0xFF059669),
                          child: Text(
                            initial,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      targetUser.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: -0.4,
                                        color: Color(0xFF0F172A),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 2.5,
                                    ),
                                    decoration: BoxDecoration(
                                      color: isStaffOrAdmin
                                          ? const Color(0xFFF1F5F9)
                                          : const Color(0xFFECFDF5),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      targetUser.role.toUpperCase(),
                                      style: TextStyle(
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.8,
                                        color: isStaffOrAdmin
                                            ? const Color(0xFF334155)
                                            : const Color(0xFF065F46),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 2),
                              Text(
                                targetUser.email,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: isStaffOrAdmin
                          ? [
                              _StatChip(
                                label: 'Working On',
                                value: '$activeCount',
                              ),
                              const SizedBox(width: 8),
                              _StatChip(
                                label: 'Completed',
                                value: '$completed',
                              ),
                              const SizedBox(width: 8),
                              _StatChip(
                                label: 'Total',
                                value: '${userProjects.length}',
                              ),
                            ]
                          : [
                              _StatChip(
                                label: 'Projects',
                                value: '${userProjects.length}',
                              ),
                              const SizedBox(width: 8),
                              _StatChip(
                                label: 'Completed',
                                value: '$completed',
                              ),
                              const SizedBox(width: 8),
                              _StatChip(
                                label: 'Quoted',
                                value: totalQuoted > 0
                                    ? totalQuoted.toStringAsFixed(0)
                                    : '—',
                              ),
                            ],
                    ),
                    if (isStaffOrAdmin) ...[
                      const SizedBox(height: 14),
                      Container(
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Column(
                          children: [
                            _InfoRow(
                              label: 'Availability',
                              value: targetUser.availability == 'in_call'
                                  ? 'In Call'
                                  : targetUser.availability == 'busy'
                                      ? 'Busy'
                                      : 'Available',
                              dotColor: targetUser.availability == 'available'
                                  ? const Color(0xFF059669)
                                  : targetUser.availability == 'in_call'
                                      ? const Color(0xFFD97706)
                                      : const Color(0xFFDC2626),
                            ),
                            const Divider(height: 1, color: Color(0xFFE2E8F0)),
                            _InfoRow(
                              label: 'Specialty',
                              value: (targetUser.specialty != null &&
                                      targetUser.specialty!.trim().isNotEmpty)
                                  ? targetUser.specialty!.trim()
                                  : 'General PCB Engineering',
                            ),
                            const Divider(height: 1, color: Color(0xFFE2E8F0)),
                            _InfoRow(
                              label: 'Date of Birth',
                              value: (targetUser.dateOfBirth != null &&
                                      targetUser.dateOfBirth!.trim().isNotEmpty)
                                  ? targetUser.dateOfBirth!.trim()
                                  : 'Not set',
                            ),
                            if (targetUser.phone != null &&
                                targetUser.phone!.trim().isNotEmpty) ...[
                              const Divider(height: 1, color: Color(0xFFE2E8F0)),
                              _InfoRow(
                                label: 'Phone',
                                value: targetUser.phone!.trim(),
                              ),
                            ],
                            const Divider(height: 1, color: Color(0xFFE2E8F0)),
                            _InfoRow(
                              label: 'Joined',
                              value: _formatJoined(targetUser.createdAt),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 20),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Text(
                  'PROJECTS (${userProjects.length})',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.2,
                    color: Color(0xFF64748B),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              if (userProjects.isEmpty)
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: const Color(0xFFE2E8F0)),
                  ),
                  child: const Center(
                    child: Text(
                      'No projects assigned yet.',
                      style: TextStyle(
                        color: Color(0xFF64748B),
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                )
              else
                for (final p in userProjects)
                  _ProjectReportCard(
                    project: p,
                    onOpenDetail: () => Navigator.push(
                      context,
                      PageRouteBuilder<void>(
                        transitionDuration: const Duration(milliseconds: 340),
                        reverseTransitionDuration: const Duration(milliseconds: 240),
                        pageBuilder: (_, _, _) => ProjectDetailScreen(
                          initialProject: p,
                          currentUser: adminUser,
                          allUsers: allUsers,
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
                              scale: Tween<double>(begin: 0.94, end: 1.0).animate(curved),
                              child: child,
                            ),
                          );
                        },
                      ),
                    ),
                    onOpenChat: () => Navigator.push(
                      context,
                      PageRouteBuilder<void>(
                        transitionDuration: const Duration(milliseconds: 340),
                        reverseTransitionDuration: const Duration(milliseconds: 240),
                        pageBuilder: (_, _, _) => ProjectDetailScreen(
                          initialProject: p,
                          currentUser: adminUser,
                          allUsers: allUsers,
                          initialTabIndex: 0,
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
                              scale: Tween<double>(begin: 0.94, end: 1.0).animate(curved),
                              child: child,
                            ),
                          );
                        },
                      ),
                    ),
                    onShowReport: () => _showReportSheet(context, p),
                  ),
            ],
          );
        },
      ),
    );
  }

  void _showReportSheet(BuildContext context, PcbProject p) {
    final stages =
        p.customStages.isNotEmpty ? p.customStages : kPcbStages;
    final pct = stageProgressPercent(p.stage, stages);
    final dfm =
        p.dfmChecklist.isNotEmpty ? p.dfmChecklist : kDefaultDfmChecklist;
    final dfmPassed = dfm.where((d) => d.checked).length;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => DraggableScrollableSheet(
        initialChildSize: 0.78,
        maxChildSize: 0.94,
        minChildSize: 0.45,
        expand: false,
        builder: (_, ctrl) => ListView(
          controller: ctrl,
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'Project Report: ${p.title}',
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 4),
            Text(
              'ID: ${p.id} • Stage: ${p.stage} ($pct%)',
              style: const TextStyle(fontSize: 12, color: Color(0xFF52525B)),
            ),
            const Divider(height: 24),
            _ReportRow(
              'Client',
              '${p.clientName} (${p.clientEmail})${p.clientPhone != null && p.clientPhone!.isNotEmpty ? ' • ${p.clientPhone}' : ''}',
            ),
            _ReportRow('Assigned Staff', p.assignedStaffName ?? 'Unassigned'),
            _ReportRow(
              'Specs',
              '${p.pcbSpecs.layers} • ${p.pcbSpecs.dimensionsMm} mm • ${p.pcbSpecs.thicknessMm} mm • ${p.pcbSpecs.surfaceFinish} • ${p.pcbSpecs.solderMask} • Qty ${p.pcbSpecs.quantity} (${p.pcbSpecs.urgency})',
            ),
            _ReportRow(
              'Quote',
              p.quotedAmount != null
                  ? '${p.currency ?? 'INR'} ${p.quotedAmount!.toStringAsFixed(0)} (${(p.quoteStatus ?? 'pending').replaceAll('_', ' ')})'
                  : 'Not quoted yet',
            ),
            if (p.showDfmAndShipping) ...[
              _ReportRow('DFM Checklist', '$dfmPassed / ${dfm.length} verified'),
              _ReportRow(
                'Shipping',
                p.shippingInfo != null
                    ? '${p.shippingInfo!.courier} • ${p.shippingInfo!.trackingNumber} (${p.shippingInfo!.status})'
                    : 'Not dispatched yet',
              ),
            ],
            const Divider(height: 24),
            const Text(
              'Stage Activity Log',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            for (final h in p.stageHistory.reversed)
              ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: Text(h.stage, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                subtitle: Text('${h.note} — ${h.updatedBy}'),
              ),
            const Divider(height: 24),
            const Text(
              'Group Chat (Client, Admin & Staff)',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            StreamBuilder<List<ProjectMessage>>(
              stream: PcbService().streamProjectMessages(
                p.id,
                channel: 'group',
              ),
              builder: (_, snap) {
                final msgs = snap.data ?? const [];
                if (msgs.isEmpty) {
                  return const Text(
                    'No group chat messages yet.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                  );
                }
                return Column(
                  children: [
                    for (final m in msgs)
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          '${m.senderName} (${m.senderRole})',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        subtitle: Text(m.text),
                      ),
                  ],
                );
              },
            ),
            const Divider(height: 24),
            const Text(
              'Call Log & Recordings',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            StreamBuilder<List<CallSession>>(
              stream: WebRtcSignalingService().streamProjectCalls(p.id),
              builder: (_, snap) {
                final calls = snap.data ?? const [];
                if (calls.isEmpty) {
                  return const Text(
                    'No calls logged yet.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF52525B)),
                  );
                }
                return Column(
                  children: [
                    for (final c in calls)
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          '${c.callerName} → ${c.calleeName} (${c.callType})',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        subtitle: Text('${c.status} • ${c.durationSec ?? 0}s'),
                        trailing: c.recordingUrl != null
                            ? TextButton.icon(
                                onPressed: () =>
                                    launchUrl(Uri.parse(c.recordingUrl!)),
                                icon: const Icon(Icons.play_circle_outline, size: 16),
                                label: const Text('Recording'),
                              )
                            : null,
                      ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _StatChip extends StatelessWidget {
  final String label;
  final String value;

  const _StatChip({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
        decoration: BoxDecoration(
          color: const Color(0xFFF8FAFC),
          border: Border.all(color: const Color(0xFFE2E8F0)),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label.toUpperCase(),
              style: const TextStyle(
                fontSize: 9.5,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.7,
                color: Color(0xFF64748B),
              ),
            ),
            const SizedBox(height: 3),
            Text(
              value,
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.3,
                color: Color(0xFF0F172A),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? dotColor;

  const _InfoRow({
    required this.label,
    required this.value,
    this.dotColor,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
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
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (dotColor != null) ...[
                  Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: dotColor,
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                Flexible(
                  child: Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ProjectReportCard extends StatelessWidget {
  final PcbProject project;
  final VoidCallback onOpenDetail;
  final VoidCallback onOpenChat;
  final VoidCallback onShowReport;

  const _ProjectReportCard({
    required this.project,
    required this.onOpenDetail,
    required this.onOpenChat,
    required this.onShowReport,
  });

  @override
  Widget build(BuildContext context) {
    final stages =
        project.customStages.isNotEmpty ? project.customStages : kPcbStages;
    final pct = stageProgressPercent(project.stage, stages);
    final dfm = project.dfmChecklist.isNotEmpty
        ? project.dfmChecklist
        : kDefaultDfmChecklist;
    final dfmPassed = dfm.where((d) => d.checked).length;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A0F172A),
            blurRadius: 14,
            offset: Offset(0, 5),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(
                    project.title,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.3,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  '$pct%',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF059669),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              '${project.stage} • Staff: ${project.assignedStaffName ?? 'Unassigned'}',
              style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
            ),
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                value: pct / 100,
                minHeight: 4.5,
                backgroundColor: const Color(0xFFEEF1F6),
                valueColor: const AlwaysStoppedAnimation<Color>(
                  Color(0xFF059669),
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              project.showDfmAndShipping
                  ? 'DFM: $dfmPassed/${dfm.length} • Quote: ${project.quotedAmount != null ? '${project.currency ?? 'INR'} ${project.quotedAmount!.toStringAsFixed(0)}' : 'Pending'} • Shipping: ${project.shippingInfo?.status ?? 'Not shipped'}'
                  : 'Quote: ${project.quotedAmount != null ? '${project.currency ?? 'INR'} ${project.quotedAmount!.toStringAsFixed(0)}' : 'Pending'}',
              style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B)),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: onShowReport,
                  icon: const Icon(Icons.assessment_outlined, size: 16),
                  label: const Text('Report'),
                ),
                OutlinedButton.icon(
                  onPressed: onOpenChat,
                  icon: const Icon(Icons.chat_outlined, size: 16),
                  label: const Text('Chat'),
                ),
                FilledButton(
                  onPressed: onOpenDetail,
                  child: const Text('Open'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _ReportRow extends StatelessWidget {
  final String label;
  final String value;

  const _ReportRow(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Color(0xFF52525B),
              ),
            ),
          ),
          Expanded(
            child: Text(value, style: const TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }
}
