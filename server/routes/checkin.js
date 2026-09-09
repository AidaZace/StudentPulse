const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');

// Calculate burnout score
function calculateBurnout(data) {
  const { study_hours, stress_level, missed_deadlines, sleep_hours, physical_activity_mins } = data;

  // Normalize to 0-10
  const studyNorm  = Math.min(study_hours / 8, 1) * 10;
  const stressNorm = stress_level; // already 1-10
  const missedNorm = Math.min(missed_deadlines / 10, 1) * 10;
  const sleepNorm  = Math.min(sleep_hours / 10, 1) * 10;
  const activityNorm = Math.min(physical_activity_mins / 60, 1) * 10;

  // Weighted formula (weights to be finalized)
  const w1 = 0.30, w2 = 0.30, w3 = 0.20, w4 = 0.10, w5 = 0.10;
  const score = (w1 * studyNorm) + (w2 * stressNorm) + (w3 * missedNorm) - (w4 * sleepNorm) - (w5 * activityNorm);

  return Math.min(Math.max(Math.round(score * 10), 0), 100);
}

// POST /api/checkin
router.post('/', async (req, res) => {
  const { user_id, mood, sleep_hours, stress_level, study_hours, physical_activity_mins, missed_deadlines } = req.body;

  if (!user_id || !mood || !sleep_hours || !stress_level || !study_hours) {
    return res.status(400).json({ error: 'All check-in fields are required' });
  }

  const today = new Date().toISOString().split('T')[0];

  // Check if already logged today
  const { data: existing } = await supabase
    .from('daily_logs')
    .select('id')
    .eq('user_id', user_id)
    .eq('date', today)
    .single();

  if (existing) {
    return res.status(409).json({ error: 'Check-in already submitted for today' });
  }

  const burnout_score = calculateBurnout({ study_hours, stress_level, missed_deadlines: missed_deadlines || 0, sleep_hours, physical_activity_mins: physical_activity_mins || 0 });

  const { data, error } = await supabase
    .from('daily_logs')
    .insert([{ user_id, date: today, mood, sleep_hours, stress_level, study_hours, physical_activity_mins: physical_activity_mins || 0, burnout_score }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  return res.status(201).json({ message: 'Check-in saved', log: data[0], burnout_score });
});

// GET /api/checkin/:user_id
router.get('/:user_id', async (req, res) => {
  const { user_id } = req.params;
  const { limit = 30 } = req.query;

  const { data, error } = await supabase
    .from('daily_logs')
    .select('*')
    .eq('user_id', user_id)
    .order('date', { ascending: false })
    .limit(limit);

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ logs: data });
});

module.exports = router;
