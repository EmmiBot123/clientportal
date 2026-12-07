import 'package:flutter/material.dart';

import '../models/pcb_models.dart';
import '../services/pcb_service.dart';

/// Full-screen, CRED-inspired light-theme project creation flow for Admin & Client.
class NewProjectScreen extends StatefulWidget {
  final AppUser currentUser;
  final List<AppUser> allUsers;

  const NewProjectScreen({
    super.key,
    required this.currentUser,
    required this.allUsers,
  });

  @override
  State<NewProjectScreen> createState() => _NewProjectScreenState();
}

class _NewProjectScreenState extends State<NewProjectScreen> {
  final _pcb = PcbService();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _dimCtrl = TextEditingController(text: '100x80');
  final _qtyCtrl = TextEditingController(text: '10');
  final _customFields = <Map<String, TextEditingController>>[];

  late List<AppUser> _clients;
  late List<AppUser> _staffList;
  String? _selectedClientUid;
  String? _selectedStaffUid;
  bool _showDimensions = true;
  bool _showQuantity = true;
  bool _saving = false;

  bool get _isAdmin => widget.currentUser.role == 'admin';

  @override
  void initState() {
    super.initState();
    _clients = widget.allUsers.where((u) => u.role == 'client').toList();
    _staffList = widget.allUsers.where((u) => u.role == 'staff').toList();
    _selectedClientUid = _clients.isNotEmpty ? _clients.first.uid : null;
    _selectedStaffUid = _staffList.isNotEmpty ? _staffList.first.uid : null;
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _dimCtrl.dispose();
    _qtyCtrl.dispose();
    for (final cf in _customFields) {
      cf['label']?.dispose();
      cf['value']?.dispose();
    }
    super.dispose();
  }

  Future<void> _openPersonPicker({
    required String title,
    required List<AppUser> people,
    required String? selectedUid,
    required bool allowUnassigned,
    required Color accentColor,
    required ValueChanged<String?> onSelected,
  }) async {
    String query = '';
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: const Color(0xFFF2F4F7),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final q = query.trim().toLowerCase();
          final filtered = people.where((u) {
            if (q.isEmpty) return true;
            return u.name.toLowerCase().contains(q) ||
                u.email.toLowerCase().contains(q);
          }).toList();

          return DraggableScrollableSheet(
            initialChildSize: 0.65,
            minChildSize: 0.4,
            maxChildSize: 0.9,
            expand: false,
            builder: (_, scrollCtrl) => Column(
              children: [
                const SizedBox(height: 10),
                Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0xFFCBD5E1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 14, 14, 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          title,
                          style: const TextStyle(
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
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                  child: Container(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    child: TextField(
                      decoration: const InputDecoration(
                        prefixIcon: Icon(
                          Icons.search_rounded,
                          size: 20,
                          color: Color(0xFF64748B),
                        ),
                        hintText: 'Search by name or email...',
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
                      onChanged: (v) => setSheetState(() => query = v),
                    ),
                  ),
                ),
                Expanded(
                  child: ListView(
                    controller: scrollCtrl,
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    children: [
                      if (allowUnassigned && q.isEmpty)
                        _PickerCapsuleRow(
                          name: 'Unassigned',
                          subtitle: 'Assign an engineer later',
                          selected: selectedUid == null,
                          accentColor: const Color(0xFF64748B),
                          isNeutral: true,
                          onTap: () {
                            onSelected(null);
                            Navigator.pop(ctx);
                          },
                        ),
                      for (final u in filtered)
                        _PickerCapsuleRow(
                          name: u.name,
                          subtitle: u.email,
                          selected: selectedUid == u.uid,
                          accentColor: accentColor,
                          onTap: () {
                            onSelected(u.uid);
                            Navigator.pop(ctx);
                          },
                        ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> _submit() async {
    final title = _titleCtrl.text.trim();
    if (title.isEmpty || _saving) return;
    if (_isAdmin && _selectedClientUid == null) return;

    setState(() => _saving = true);
    try {
      final specs = PcbSpecs(
        layers: '',
        dimensionsMm: _showDimensions && _dimCtrl.text.trim().isNotEmpty
            ? _dimCtrl.text.trim()
            : '',
        thicknessMm: '',
        surfaceFinish: '',
        solderMask: '',
        quantity: _showQuantity ? (int.tryParse(_qtyCtrl.text) ?? 0) : 0,
        urgency: '',
      );

      if (_isAdmin) {
        final client = _clients.firstWhere((c) => c.uid == _selectedClientUid);
        final staff = _selectedStaffUid != null
            ? _staffList.firstWhere((s) => s.uid == _selectedStaffUid)
            : null;
        await _pcb.createProjectByAdmin(
          client: client,
          staff: staff,
          adminName: widget.currentUser.name,
          title: title,
          description: _descCtrl.text,
          specs: specs,
          customFields: _customFields
              .map(
                (cf) => {
                  'label': cf['label']!.text.trim(),
                  'value': cf['value']!.text.trim(),
                },
              )
              .where((cf) => cf['label']!.isNotEmpty)
              .toList(),
        );
      } else {
        await _pcb.createProjectByClient(
          client: widget.currentUser,
          title: title,
          description: _descCtrl.text,
          specs: specs,
        );
      }

      if (mounted) Navigator.pop(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF2F4F7),
      appBar: AppBar(
        backgroundColor: const Color(0xFFF2F4F7),
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded, color: Color(0xFF0F172A)),
          onPressed: () => Navigator.pop(context),
        ),
        title: const Text(
          'New Project',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            color: Color(0xFF0F172A),
          ),
        ),
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 14),
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: Color(0xFFE2E8F0))),
          ),
          child: FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFF0F172A),
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(52),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
            onPressed: _saving ? null : _submit,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  _saving
                      ? 'Creating...'
                      : (_isAdmin ? 'Launch Project' : 'Submit Request'),
                  style: const TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.2,
                  ),
                ),
                if (!_saving) ...[
                  const SizedBox(width: 8),
                  const Icon(Icons.arrow_forward_rounded, size: 18),
                ],
              ],
            ),
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          // 1. Clean Hero Title & Notes Card
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFFE2E8F0)),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x080F172A),
                  blurRadius: 14,
                  offset: Offset(0, 5),
                ),
              ],
            ),
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'WHAT ARE WE BUILDING?',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.2,
                    color: Color(0xFF94A3B8),
                  ),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _titleCtrl,
                  autofocus: true,
                  textCapitalization: TextCapitalization.sentences,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.5,
                    color: Color(0xFF0F172A),
                  ),
                  decoration: const InputDecoration(
                    hintText: 'e.g. 48V BLDC Motor Controller',
                    hintStyle: TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFFCBD5E1),
                    ),
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: EdgeInsets.zero,
                    filled: false,
                  ),
                ),
                const Divider(height: 20, color: Color(0xFFF1F5F9)),
                TextField(
                  controller: _descCtrl,
                  maxLines: 3,
                  minLines: 2,
                  style: const TextStyle(
                    fontSize: 14,
                    color: Color(0xFF334155),
                    height: 1.45,
                  ),
                  decoration: const InputDecoration(
                    hintText: 'Add engineering notes, stackup goals, or brief...',
                    hintStyle: TextStyle(
                      fontSize: 13.5,
                      color: Color(0xFF94A3B8),
                    ),
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: EdgeInsets.zero,
                    filled: false,
                  ),
                ),
              ],
            ),
          ),

          if (_isAdmin) ...[
            const SizedBox(height: 20),
            const _SectionLabel('PEOPLE'),
            const SizedBox(height: 8),
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  _SelectorTile(
                    kicker: 'CLIENT',
                    name: _clients
                            .cast<AppUser?>()
                            .firstWhere(
                              (c) => c?.uid == _selectedClientUid,
                              orElse: () => null,
                            )
                            ?.name ??
                        'Select Client',
                    subtitle: _clients
                        .cast<AppUser?>()
                        .firstWhere(
                          (c) => c?.uid == _selectedClientUid,
                          orElse: () => null,
                        )
                        ?.email,
                    accentColor: const Color(0xFF059669),
                    onTap: () => _openPersonPicker(
                      title: 'Select Client',
                      people: _clients,
                      selectedUid: _selectedClientUid,
                      allowUnassigned: false,
                      accentColor: const Color(0xFF059669),
                      onSelected: (uid) =>
                          setState(() => _selectedClientUid = uid),
                    ),
                  ),
                  const Divider(
                    height: 1,
                    indent: 66,
                    endIndent: 16,
                    color: Color(0xFFF1F5F9),
                  ),
                  _SelectorTile(
                    kicker: 'ENGINEER',
                    name: _selectedStaffUid == null
                        ? 'Unassigned'
                        : (_staffList
                                .cast<AppUser?>()
                                .firstWhere(
                                  (s) => s?.uid == _selectedStaffUid,
                                  orElse: () => null,
                                )
                                ?.name ??
                            'Unassigned'),
                    subtitle: _selectedStaffUid == null
                        ? 'Assign later'
                        : _staffList
                            .cast<AppUser?>()
                            .firstWhere(
                              (s) => s?.uid == _selectedStaffUid,
                              orElse: () => null,
                            )
                            ?.specialty,
                    accentColor: const Color(0xFF0F172A),
                    isUnassigned: _selectedStaffUid == null,
                    onTap: () => _openPersonPicker(
                      title: 'Assign Engineer',
                      people: _staffList,
                      selectedUid: _selectedStaffUid,
                      allowUnassigned: true,
                      accentColor: const Color(0xFF0F172A),
                      onSelected: (uid) =>
                          setState(() => _selectedStaffUid = uid),
                    ),
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 20),
          // 4. Clean Specs & Custom Fields Card
          _SectionLabel('BOARD SPECS'),
          const SizedBox(height: 8),
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_isAdmin) ...[
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      _MiniToggle(
                        label: 'Dimensions',
                        selected: _showDimensions,
                        onTap: () => setState(
                          () => _showDimensions = !_showDimensions,
                        ),
                      ),
                      _MiniToggle(
                        label: 'Quantity',
                        selected: _showQuantity,
                        onTap: () => setState(
                          () => _showQuantity = !_showQuantity,
                        ),
                      ),
                      GestureDetector(
                        onTap: () => setState(() {
                          _customFields.add({
                            'label': TextEditingController(),
                            'value': TextEditingController(),
                          });
                        }),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.add_rounded, size: 15),
                              SizedBox(width: 4),
                              Text(
                                'Custom Field',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (_showDimensions || _showQuantity)
                    const SizedBox(height: 14),
                ],
                if (_showDimensions || _showQuantity)
                  Row(
                    children: [
                      if (_showDimensions)
                        Expanded(
                          child: _SpecBox(
                            label: 'DIMENSIONS (MM)',
                            controller: _dimCtrl,
                            hint: '100x80',
                          ),
                        ),
                      if (_showDimensions && _showQuantity)
                        const SizedBox(width: 10),
                      if (_showQuantity)
                        Expanded(
                          child: _SpecBox(
                            label: 'QUANTITY',
                            controller: _qtyCtrl,
                            hint: '10',
                            keyboardType: TextInputType.number,
                          ),
                        ),
                    ],
                  ),
                for (int i = 0; i < _customFields.length; i++) ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: _SpecBox(
                          label: 'FIELD NAME',
                          controller: _customFields[i]['label']!,
                          hint: 'e.g. Copper',
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SpecBox(
                          label: 'VALUE',
                          controller: _customFields[i]['value']!,
                          hint: 'e.g. 2oz',
                        ),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        onPressed: () =>
                            setState(() => _customFields.removeAt(i)),
                        icon: const Icon(
                          Icons.close_rounded,
                          size: 18,
                          color: Color(0xFFDC2626),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w800,
          letterSpacing: 1.2,
          color: Color(0xFF64748B),
        ),
      ),
    );
  }
}

class _SelectorTile extends StatelessWidget {
  final String kicker;
  final String name;
  final String? subtitle;
  final Color accentColor;
  final bool isUnassigned;
  final VoidCallback onTap;

  const _SelectorTile({
    required this.kicker,
    required this.name,
    this.subtitle,
    required this.accentColor,
    this.isUnassigned = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final initial = name.isNotEmpty ? name[0].toUpperCase() : '?';
    return InkWell(
      borderRadius: BorderRadius.circular(22),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            CircleAvatar(
              radius: 20,
              backgroundColor: isUnassigned
                  ? const Color(0xFFF1F5F9)
                  : accentColor.withValues(alpha: 0.12),
              child: isUnassigned
                  ? const Icon(
                      Icons.person_off_outlined,
                      size: 18,
                      color: Color(0xFF64748B),
                    )
                  : Text(
                      initial,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: accentColor,
                      ),
                    ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    kicker,
                    style: const TextStyle(
                      fontSize: 9.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1.0,
                      color: Color(0xFF94A3B8),
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  if (subtitle != null && subtitle!.isNotEmpty)
                    Text(
                      subtitle!,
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
            const Icon(
              Icons.unfold_more_rounded,
              size: 19,
              color: Color(0xFF94A3B8),
            ),
          ],
        ),
      ),
    );
  }
}

class _PickerCapsuleRow extends StatelessWidget {
  final String name;
  final String subtitle;
  final bool selected;
  final Color accentColor;
  final bool isNeutral;
  final VoidCallback onTap;

  const _PickerCapsuleRow({
    required this.name,
    required this.subtitle,
    required this.selected,
    required this.accentColor,
    this.isNeutral = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final initial = name.isNotEmpty ? name[0].toUpperCase() : '?';
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        color: selected ? const Color(0xFF0F172A) : Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: selected ? const Color(0xFF0F172A) : const Color(0xFFE2E8F0),
        ),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(10, 9, 16, 9),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 19,
                  backgroundColor: selected
                      ? Colors.white.withValues(alpha: 0.16)
                      : (isNeutral
                          ? const Color(0xFFF1F5F9)
                          : accentColor.withValues(alpha: 0.12)),
                  child: isNeutral
                      ? Icon(
                          Icons.person_off_outlined,
                          size: 16,
                          color: selected
                              ? Colors.white
                              : const Color(0xFF64748B),
                        )
                      : Text(
                          initial,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: selected ? Colors.white : accentColor,
                          ),
                        ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                          color: selected
                              ? Colors.white
                              : const Color(0xFF0F172A),
                        ),
                      ),
                      Text(
                        subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12,
                          color: selected
                              ? Colors.white.withValues(alpha: 0.72)
                              : const Color(0xFF64748B),
                        ),
                      ),
                    ],
                  ),
                ),
                if (selected)
                  const Icon(
                    Icons.check_circle_rounded,
                    size: 19,
                    color: Color(0xFF34D399),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MiniToggle extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _MiniToggle({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFF0F172A) : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected
                ? const Color(0xFF0F172A)
                : const Color(0xFFE2E8F0),
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (selected) ...[
              const Icon(Icons.check_rounded, size: 13, color: Colors.white),
              const SizedBox(width: 4),
            ],
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: selected ? Colors.white : const Color(0xFF475569),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SpecBox extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final String hint;
  final TextInputType? keyboardType;

  const _SpecBox({
    required this.label,
    required this.controller,
    required this.hint,
    this.keyboardType,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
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
          TextField(
            controller: controller,
            keyboardType: keyboardType,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: Color(0xFF0F172A),
            ),
            decoration: InputDecoration(
              hintText: hint,
              hintStyle: const TextStyle(color: Color(0xFFCBD5E1)),
              isDense: true,
              border: InputBorder.none,
              enabledBorder: InputBorder.none,
              focusedBorder: InputBorder.none,
              contentPadding: EdgeInsets.zero,
              filled: false,
            ),
          ),
        ],
      ),
    );
  }
}
