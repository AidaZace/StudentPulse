const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');

// Calculate productivity score
function calculateProductivity(studyHours, weeklyGoal, completionRate, consistencyDays) {
  const studyEfficiency = Math.min(studyHours / weeklyGoal, 1);
  const consistency = consistencyDays / 7;
  const score = (studyEfficiency * 0.4) + (completionRate * 0.4) + (consistency * 0.2);
  return Math.round(score * 100);
}

// GET /api/scores/weekly/:user_id
router.get('/weekly/:user_id', async (req, res) => {
  const { user_id } = req.params;

  // Get last 7 days of logs
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const fromDate = sevenDaysAgo.toISOString().split('T')[0];

  const { data: logs, error: logsError } = await supabase
    .from('daily_logs')
    .select('*')
    .eq('user_id', user_id)
    .gte('date', fromDate);

  if (logsError) return res.status(500).json({ error: logsError.message });

  // Get tasks for completion rate
  const { data: tasks } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', user_id)
    .gte('deadline', fromDate);

  const totalStudyHours = logs.reduce((sum, l) => sum + (l.study_hours || 0), 0);
  const avgBurnout = logs.length > 0 ? Math.round(logs.reduce((sum, l) => sum + l.burnout_score, 0) / logs.length) : 0;
  const consistencyDays = logs.length;

  const completedTasks = tasks ? tasks.filter(t => t.status === 'completed').length : 0;
  const totalTasks = tasks ? tasks.length : 0;
  const completionRate = totalTasks > 0 ? completedTasks / totalTasks : 0;

  const productivityScore = calculateProductivity(totalStudyHours, 20, completionRate, consistencyDays);

  return res.status(200).json({
    avg_burnout: avgBurnout,
    productivity_score: productivityScore,
    total_study_hours: totalStudyHours,
    consistency_days: consistencyDays,
    completion_rate: Math.round(completionRate * 100),
    logs
  });
});

// GET /api/scores/trend/:user_id
router.get('/trend/:user_id', async (req, res) => {
  const { user_id } = req.params;

  const { data, error } = await supabase
    .from('daily_logs')
    .select('date, burnout_score, mood, study_hours')
    .eq('user_id', user_id)
    .order('date', { ascending: true })
    .limit(30);

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ trend: data });
});

module.exports = router;
