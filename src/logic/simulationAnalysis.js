const numbers = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i);
const topicGroups = {
  'verbal.logic': [...numbers(1, 5), ...numbers(21, 25)],
  'verbal.completion': [...numbers(6, 9), ...numbers(26, 29)],
  'verbal.reading': [...numbers(10, 15), ...numbers(30, 35)],
  'verbal.analogies': [...numbers(16, 20), ...numbers(36, 40)],
  'quantitative.arithmetic': [41, 47, 56, 65, 68, 74, 75, 76],
  'quantitative.percent': [44, 50, 59, 62, 80],
  'quantitative.algebra': [42, 45, 48, 49, 51, 57, 60, 61, 64, 69, 71, 73, 77, 78, 79],
  'quantitative.geometry': [43, 46, 52, 58, 63, 66, 70, 72],
  'quantitative.data': [53, 54, 55, 67],
};
const topicByQuestion = new Map(Object.entries(topicGroups).flatMap(([topic, items]) => items.map((n) => [n, topic])));

export function analyzeSimulation(run, key) {
  const questions = key.map((correct, i) => {
    const n = i + 1;
    const answer = run.answers[n];
    return { n, answer, correct, topic: topicByQuestion.get(n), outcome: !answer ? 'blank' : answer === correct ? 'correct' : 'wrong',
      active: 0, visits: 0, changes: 0, ...run.metrics[n] };
  });
  const topics = Object.keys(topicGroups).map((topic) => {
    const rows = questions.filter((row) => row.topic === topic);
    return {
      topic, total: rows.length,
      wrong: rows.filter((row) => row.outcome === 'wrong').length,
      blank: rows.filter((row) => row.outcome === 'blank').length,
      active: rows.reduce((sum, row) => sum + row.active, 0),
      returns: rows.reduce((sum, row) => sum + Math.max(0, row.visits - 1), 0),
      changes: rows.reduce((sum, row) => sum + row.changes, 0),
    };
  }).sort((a, b) => (b.wrong + b.blank) / b.total - (a.wrong + a.blank) / a.total);
  return { questions, topics, score: questions.filter((q) => q.outcome === 'correct').length,
    longest: questions.filter((q) => q.active > 0).sort((a, b) => b.active - a.active).slice(0, 5) };
}
