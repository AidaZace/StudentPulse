const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password, weekly_study_goal } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name, weekly_study_goal: weekly_study_goal || 20 }
    }
  });

  if (error) return res.status(400).json({ error: error.message });
  return res.status(201).json({ message: 'Registration successful', user: data.user });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return res.status(401).json({ error: 'Invalid email or password' });
  return res.status(200).json({ message: 'Login successful', session: data.session, user: data.user });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  const { error } = await supabase.auth.signOut();
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ message: 'Logged out successfully' });
});

module.exports = router;
