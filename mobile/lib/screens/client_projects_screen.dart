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

  @override
  Widget build(BuildContext context) {
    final pcb = PcbService();

    return Scaffold(
      appBar: AppBar(
        title: Text('${targetUser.name} • Projects'),
      ),
      body: StreamBuilder<List<PcbProject>>(
        stream: pcb.streamProjectsForUser(adminUser),
        builder: (_, snap) {
          final allProjects = snap.data ?? const [];
          final userProjects = allProjects.where((p) {
            if (targetUser.role == 'staff') {
              return p.assignedStaffId == targetUser.uid;
            }
            return p.clientId == targetUser.uid;
          }).toList();

          final completed =
              userProjects.where((p) => p.stage == 'Completed').length;
          final totalQuoted = userProjects.fold<double>(
            0,
            (sum, p) => sum + (p.quotedAmount ?? 0),
          );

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
                        targetUser.name,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${targetUser.email} • ${targetUser.role.toUpperCase()}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF52525B),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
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
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                'Projects & Reports (${userProjects.length})',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),
              if (userProjects.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(20),
                    child: Center(
                      child: Text('No projects found for this user yet.'),
                    ),
                  ),
                )
              else
                for (final p in userProjects)
                  _ProjectReportCard(
                    project: p,
                    onOpenDetail: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => ProjectDetailScreen(
                          initialProject: p,
                          currentUser: adminUser,
                          allUsers: allUsers,
                        ),
                      ),
                    ),
                    onOpenChat: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => ProjectDetailScreen(
                          initialProject: p,
                          currentUser: adminUser,
                          allUsers: allUsers,
                          initialTabIndex: 3,
                        ),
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
            _ReportRow('DFM Checklist', '$dfmPassed / ${dfm.length} verified'),
            _ReportRow(
              'Shipping',
              p.shippingInfo != null
                  ? '${p.shippingInfo!.courier} • ${p.shippingInfo!.trackingNumber} (${p.shippingInfo!.status})'
                  : 'Not dispatched yet',
            ),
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
              'Staff ↔ Client Private Chat',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            StreamBuilder<List<ProjectMessage>>(
              stream: PcbService().streamProjectMessages(
                p.id,
                channel: 'staff_client',
              ),
              builder: (_, snap) {
                final msgs = snap.data ?? const [];
                if (msgs.isEmpty) {
                  return const Text(
                    'No private Staff ↔ Client messages yet.',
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
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
        decoration: BoxDecoration(
          color: const Color(0xFFFAFAFA),
          border: Border.all(color: const Color(0xFFE4E4E7)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: const TextStyle(fontSize: 11, color: Color(0xFF52525B)),
            ),
            Text(
              value,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          ],
        ),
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

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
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
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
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
              '${project.stage} • Staff: ${project.assignedStaffName ?? 'Unassigned'}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF52525B)),
            ),
            const SizedBox(height: 6),
            LinearProgressIndicator(value: pct / 100),
            const SizedBox(height: 8),
            Text(
              'DFM: $dfmPassed/${dfm.length} • Quote: ${project.quotedAmount != null ? '${project.currency ?? 'INR'} ${project.quotedAmount!.toStringAsFixed(0)}' : 'Pending'} • Shipping: ${project.shippingInfo?.status ?? 'Not shipped'}',
              style: const TextStyle(fontSize: 11, color: Color(0xFF52525B)),
            ),
            const SizedBox(height: 10),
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
                  child: const Text('Open Project'),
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
