const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');

// GET /api/tasks/:user_id
router.get('/:user_id', async (req, res) => {
  const { user_id } = req.params;

  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', user_id)
    .order('deadline', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ tasks: data });
});

// POST /api/tasks
router.post('/', async (req, res) => {
  const { user_id, title, deadline } = req.body;

  if (!user_id || !title || !deadline) {
    return res.status(400).json({ error: 'user_id, title and deadline are required' });
  }

  const { data, error } = await supabase
    .from('tasks')
    .insert([{ user_id, title, deadline, status: 'pending' }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  return res.status(201).json({ message: 'Task created', task: data[0] });
});

// PATCH /api/tasks/:id
router.patch('/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status) return res.status(400).json({ error: 'Status is required' });

  const { data, error } = await supabase
    .from('tasks')
    .update({ status })
    .eq('id', id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ message: 'Task updated', task: data[0] });
});

// DELETE /api/tasks/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', id);

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ message: 'Task deleted' });
});

module.exports = router;
