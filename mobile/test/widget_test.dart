import 'package:flutter_test/flutter_test.dart';

import 'package:aronlabz_mobile/models/pcb_models.dart';

void main() {
  test('stageProgressPercent calculates expected progress', () {
    expect(stageProgressPercent('Request Submitted'), 17);
    expect(stageProgressPercent('Completed'), 100);
  });

  test('PcbProject.fromMap parses specs and defaults cleanly', () {
    final proj = PcbProject.fromMap({
      'title': '48V Controller',
      'description': '4-layer BLDC',
      'clientId': 'c1',
      'clientName': 'AA',
      'clientEmail': 'aa@example.com',
      'stage': 'Assigned',
      'pcbSpecs': {'layers': '4 Layers', 'quantity': 10},
    }, 'p1');

    expect(proj.id, 'p1');
    expect(proj.title, '48V Controller');
    expect(proj.pcbSpecs.layers, '4 Layers');
    expect(proj.pcbSpecs.quantity, 10);
  });
}
