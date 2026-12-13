import { narrationTranscript } from '../../prisma/lesson-audio.js';

describe('narrationTranscript', () => {
  // Plan 91, 1.8-63: the job ad's requirements reached the learner as one run-on line.
  it('puts every list item on its own line, quoted or not', () => {
    const body = [
      '> **Backend-utvikler søkes**',
      '>',
      '> Vi ønsker at du:',
      '> - har erfaring med Java',
      '> - kan grunnleggende SQL',
      '',
      'Etterpå:',
      '1. Send søknad',
      '2. Vent på svar',
      '   innen fredag',
    ].join('\n');

    expect(narrationTranscript(body, 'nb').split('\n')).toEqual([
      'Backend-utvikler søkes',
      'Vi ønsker at du:',
      '• har erfaring med Java',
      '• kan grunnleggende SQL',
      'Etterpå:',
      '• Send søknad',
      '• Vent på svar innen fredag',
    ]);
  });

  it('keeps turns under their speaker', () => {
    expect(narrationTranscript('**Erik:** Hei!\n\n**Ingrid:** Hallo.', 'nb')).toBe(
      'Erik: Hei!\nIngrid: Hallo.',
    );
  });
});
