// Plan 104, Н4: the subjects of the labelled set as exercise-engine hands them to ai-service, built by
// the engine's own code. Runs inside the engine container; called by plan-104-eval.mjs. Free.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fromPersisted as readTask, snapshotRubric } from '@ssz/shared-kernel/writing-task';
import { fromPersisted as readSpeech, snapshotOf } from '@ssz/shared-kernel/read-aloud';

const at = (name) =>
  import(pathToFileURL(`${process.cwd()}/dist/src/modules/ai-drafts/application/queries/get-review-subject/${name}.js`).href);
const { writingTaskSubject } = await at('writing-task-subject');
const { speechSubject, tasksToMark } = await at('speech-subject');

const { written, spoken, exercises } = JSON.parse(readFileSync(process.env.IN, 'utf8'));
const tasksOf = (ex) =>
  (ex.speechTasks ?? []).map(({ item, task, yes, partly }) => ({
    itemKey: item ?? null, taskKey: task, criteria: yes && partly ? { yes, partly } : null,
  }));

const out = {
  written: written.map(({ id, exercise, text }) => {
    const ex = exercises[exercise];
    const document = readTask({ id: '', moduleId: '', title: '', updatedAt: '' }, ex.content, ex.expectedAnswers);
    return {
      id,
      subject: writingTaskSubject(ex.content, ex.expectedAnswers, { text, ticked: [] }, 'nb', snapshotRubric(document)),
      speechTasks: tasksToMark(tasksOf(ex)),
    };
  }),
  spoken: spoken.map(({ work, exercise, answers }) => {
    const ex = exercises[exercise];
    const document = readSpeech(ex.content, ex.expectedAnswers);
    const subject = speechSubject(ex, {
      submittedAnswer: { recordings: Object.entries(answers).map(([itemId, id]) => ({ itemId, assetId: id, seconds: 20, takes: 1 })) },
      targetLanguage: 'nb',
      rubricSnapshot: snapshotOf(document),
      speechTasks: tasksOf(ex),
    });
    // A prompt the set has no take of: the model is told there are more answers, as for a carried one.
    subject.carriedItemIds = document.prompts.map((p) => p.id).filter((id) => !(id in answers));
    return { work, answers, subject };
  }),
};
process.stdout.write(JSON.stringify(out));
