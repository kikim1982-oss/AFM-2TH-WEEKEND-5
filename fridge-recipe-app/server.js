require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const { Pool } = require('pg');
const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const app = express();
const PORT = process.env.PORT || 3001;

// ── DB Connection ──────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// ── Middleware ──────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ── Helper: consistent JSON response ───────────────────────────
function success(res, data, status = 200) {
  res.status(status).json({ success: true, data });
}

function fail(res, message, status = 400) {
  res.status(status).json({ success: false, message });
}

// ================================================================
//  INGREDIENTS API
// ================================================================

// GET /api/ingredients — 전체 재료 목록 (expiry_date 오름차순)
app.get('/api/ingredients', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM ingredients ORDER BY expiry_date ASC'
    );
    success(res, rows);
  } catch (err) {
    console.error('GET /api/ingredients error:', err.message);
    fail(res, 'Failed to fetch ingredients', 500);
  }
});

// GET /api/ingredients/:id — 단일 재료 조회
app.get('/api/ingredients/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM ingredients WHERE id = $1',
      [req.params.id]
    );
    if (rows.length === 0) return fail(res, 'Ingredient not found', 404);
    success(res, rows[0]);
  } catch (err) {
    console.error('GET /api/ingredients/:id error:', err.message);
    fail(res, 'Failed to fetch ingredient', 500);
  }
});

// POST /api/ingredients — 재료 추가
app.post('/api/ingredients', async (req, res) => {
  try {
    const { name, quantity, location, expiry_date, emoji } = req.body;
    if (!name) return fail(res, 'name is required');

    const { rows } = await pool.query(
      `INSERT INTO ingredients (name, quantity, location, expiry_date, emoji)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [name, quantity || null, location || null, expiry_date || null, emoji || null]
    );
    success(res, rows[0], 201);
  } catch (err) {
    console.error('POST /api/ingredients error:', err.message);
    fail(res, 'Failed to add ingredient', 500);
  }
});

// PUT /api/ingredients/:id — 재료 수정
app.put('/api/ingredients/:id', async (req, res) => {
  try {
    const { name, quantity, location, expiry_date, emoji } = req.body;
    const { rows } = await pool.query(
      `UPDATE ingredients
       SET name = COALESCE($1, name),
           quantity = COALESCE($2, quantity),
           location = COALESCE($3, location),
           expiry_date = COALESCE($4, expiry_date),
           emoji = COALESCE($5, emoji)
       WHERE id = $6
       RETURNING *`,
      [name, quantity, location, expiry_date, emoji, req.params.id]
    );
    if (rows.length === 0) return fail(res, 'Ingredient not found', 404);
    success(res, rows[0]);
  } catch (err) {
    console.error('PUT /api/ingredients/:id error:', err.message);
    fail(res, 'Failed to update ingredient', 500);
  }
});

// DELETE /api/ingredients/:id — 재료 삭제
app.delete('/api/ingredients/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'DELETE FROM ingredients WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (rows.length === 0) return fail(res, 'Ingredient not found', 404);
    success(res, rows[0]);
  } catch (err) {
    console.error('DELETE /api/ingredients/:id error:', err.message);
    fail(res, 'Failed to delete ingredient', 500);
  }
});

// ================================================================
//  RECIPES API
// ================================================================

// GET /api/recipes — 전체 레시피 목록 (ingredients + steps 포함)
app.get('/api/recipes', async (_req, res) => {
  try {
    const { rows: recipes } = await pool.query(
      'SELECT * FROM recipes ORDER BY created_at DESC'
    );

    const { rows: allRI } = await pool.query(
      `SELECT ri.recipe_id, ri.ingredient_id, ri.ingredient_name, ri.amount, ri.is_optional
       FROM recipe_ingredients ri
       ORDER BY ri.id ASC`
    );

    const { rows: allSteps } = await pool.query(
      `SELECT recipe_id, step_number, title, description
       FROM recipe_steps
       ORDER BY recipe_id, step_number ASC`
    );

    const ingredientMap = {};
    for (const ri of allRI) {
      if (!ingredientMap[ri.recipe_id]) ingredientMap[ri.recipe_id] = [];
      ingredientMap[ri.recipe_id].push({
        ingredient_id: ri.ingredient_id,
        ingredient_name: ri.ingredient_name,
        amount: ri.amount,
        is_optional: ri.is_optional,
      });
    }

    const stepMap = {};
    for (const s of allSteps) {
      if (!stepMap[s.recipe_id]) stepMap[s.recipe_id] = [];
      stepMap[s.recipe_id].push({ step_number: s.step_number, title: s.title, description: s.description });
    }

    const data = recipes.map((r) => ({
      ...r,
      ingredients: ingredientMap[r.id] || [],
      steps: stepMap[r.id] || [],
    }));

    success(res, data);
  } catch (err) {
    console.error('GET /api/recipes error:', err.message);
    fail(res, 'Failed to fetch recipes', 500);
  }
});

// GET /api/recipes/:id — 단일 레시피 상세 (ingredients + steps 포함)
app.get('/api/recipes/:id', async (req, res) => {
  try {
    const { rows: recipes } = await pool.query(
      'SELECT * FROM recipes WHERE id = $1',
      [req.params.id]
    );
    if (recipes.length === 0) return fail(res, 'Recipe not found', 404);

    const { rows: ingredients } = await pool.query(
      `SELECT ingredient_id, ingredient_name, amount, is_optional
       FROM recipe_ingredients
       WHERE recipe_id = $1
       ORDER BY id ASC`,
      [req.params.id]
    );

    const { rows: steps } = await pool.query(
      `SELECT step_number, title, description
       FROM recipe_steps
       WHERE recipe_id = $1
       ORDER BY step_number ASC`,
      [req.params.id]
    );

    success(res, { ...recipes[0], ingredients, steps });
  } catch (err) {
    console.error('GET /api/recipes/:id error:', err.message);
    fail(res, 'Failed to fetch recipe', 500);
  }
});

// POST /api/recipes/ai-generate — AI로 레시피 자동 생성 후 DB 저장
app.post('/api/recipes/ai-generate', async (req, res) => {
  const client = await pool.connect();
  try {
    // DB에서 전체 재료 목록 가져오기
    const { rows: ingredients } = await client.query(
      'SELECT name, quantity FROM ingredients ORDER BY expiry_date ASC'
    );
    if (ingredients.length === 0) return fail(res, '냉장고에 재료가 없습니다.');

    const ingredientList = ingredients.map(i => `${i.name}(${i.quantity})`).join(', ');

    const prompt = `
당신은 요리 전문가입니다. 다음 냉장고 재료를 활용하여 맛있는 레시피 1개를 만들어주세요.

냉장고 재료: ${ingredientList}

아래 JSON 형식으로만 응답하세요. 다른 텍스트는 절대 포함하지 마세요:
{
  "name": "레시피 이름",
  "description": "레시피에 대한 한 두 문장 설명",
  "cook_time": "조리 시간 (예: 20분)",
  "difficulty": "쉬움 또는 보통 또는 어려움",
  "servings": 2,
  "ingredients": [
    { "ingredient_name": "재료명", "amount": "양 (예: 200g)" }
  ],
  "steps": [
    { "title": "단계 제목", "description": "단계별 조리 방법" }
  ]
}

조건:
- difficulty는 반드시 "쉬움", "보통", "어려움" 중 하나
- 재료는 냉장고에 있는 재료 위주로 사용
- steps는 3~7단계로 구성
- 모든 텍스트는 한국어로 작성
`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.8,
    });

    let recipe;
    try {
      recipe = JSON.parse(completion.choices[0].message.content);
    } catch {
      return fail(res, 'AI 응답을 파싱할 수 없습니다.', 500);
    }

    const { name, description, cook_time, difficulty, servings, ingredients: recipeIngs = [], steps = [] } = recipe;
    if (!name || !cook_time || !['쉬움', '보통', '어려움'].includes(difficulty)) {
      return fail(res, 'AI가 올바른 레시피 형식을 반환하지 않았습니다.', 500);
    }

    await client.query('BEGIN');

    const { rows: [saved] } = await client.query(
      `INSERT INTO recipes (name, description, cook_time, difficulty, servings)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), description?.trim() || null, cook_time.trim(), difficulty, Number(servings) || 2]
    );

    const savedIngredients = [];
    for (const ing of recipeIngs) {
      if (!ing.ingredient_name?.trim()) continue;
      const { rows: [ri] } = await client.query(
        `INSERT INTO recipe_ingredients (recipe_id, ingredient_name, amount)
         VALUES ($1, $2, $3) RETURNING *`,
        [saved.id, ing.ingredient_name.trim(), ing.amount?.trim() || null]
      );
      savedIngredients.push(ri);
    }

    const savedSteps = [];
    let stepNum = 1;
    for (const step of steps) {
      if (!step.description?.trim()) continue;
      const { rows: [s] } = await client.query(
        `INSERT INTO recipe_steps (recipe_id, step_number, title, description)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [saved.id, stepNum++, step.title?.trim() || null, step.description.trim()]
      );
      savedSteps.push(s);
    }

    await client.query('COMMIT');
    success(res, { ...saved, ingredients: savedIngredients, steps: savedSteps }, 201);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/recipes/ai-generate error:', err.message);
    fail(res, 'AI 레시피 생성에 실패했습니다.', 500);
  } finally {
    client.release();
  }
});

// POST /api/recipes/search — 재료명 배열로 레시피 검색
app.post('/api/recipes/search', async (req, res) => {
  try {
    const { ingredient_names } = req.body;
    if (!ingredient_names || !Array.isArray(ingredient_names) || ingredient_names.length === 0) {
      return fail(res, 'ingredient_names array is required');
    }

    // 1개 이상 일치하는 레시피를 match_count 내림차순으로 조회
    const { rows: matched } = await pool.query(
      `SELECT r.*, COUNT(ri.id)::int AS match_count
       FROM recipes r
       JOIN recipe_ingredients ri ON ri.recipe_id = r.id
       WHERE ri.ingredient_name = ANY($1)
       GROUP BY r.id
       ORDER BY match_count DESC, r.name ASC`,
      [ingredient_names]
    );

    // 각 레시피에 ingredients 배열 첨부
    const recipeIds = matched.map((r) => r.id);
    let ingredientMap = {};

    if (recipeIds.length > 0) {
      const { rows: allRI } = await pool.query(
        `SELECT recipe_id, ingredient_id, ingredient_name, amount, is_optional
         FROM recipe_ingredients
         WHERE recipe_id = ANY($1)
         ORDER BY id ASC`,
        [recipeIds]
      );
      for (const ri of allRI) {
        if (!ingredientMap[ri.recipe_id]) ingredientMap[ri.recipe_id] = [];
        ingredientMap[ri.recipe_id].push({
          ingredient_id: ri.ingredient_id,
          ingredient_name: ri.ingredient_name,
          amount: ri.amount,
          is_optional: ri.is_optional,
        });
      }
    }

    const data = matched.map((r) => ({
      ...r,
      ingredients: ingredientMap[r.id] || [],
    }));

    success(res, data);
  } catch (err) {
    console.error('POST /api/recipes/search error:', err.message);
    fail(res, 'Failed to search recipes', 500);
  }
});

// POST /api/recipes — 레시피 추가 (재료 + 조리 순서 트랜잭션)
app.post('/api/recipes', async (req, res) => {
  const client = await pool.connect();
  try {
    const { name, description, cook_time, difficulty, servings, ingredients = [], steps = [] } = req.body;
    if (!name || !name.trim()) return fail(res, 'name is required');
    if (!cook_time || !cook_time.trim()) return fail(res, 'cook_time is required');
    if (!['쉬움', '보통', '어려움'].includes(difficulty)) return fail(res, 'difficulty must be 쉬움, 보통, or 어려움');

    await client.query('BEGIN');

    const { rows: [recipe] } = await client.query(
      `INSERT INTO recipes (name, description, cook_time, difficulty, servings)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), description?.trim() || null, cook_time.trim(), difficulty, Number(servings) || 2]
    );

    const savedIngredients = [];
    for (const ing of ingredients) {
      if (!ing.ingredient_name?.trim()) continue;
      const { rows: [ri] } = await client.query(
        `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, ingredient_name, amount, is_optional)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [recipe.id, ing.ingredient_id || null, ing.ingredient_name.trim(), ing.amount?.trim() || null, ing.is_optional || false]
      );
      savedIngredients.push(ri);
    }

    const savedSteps = [];
    let stepNum = 1;
    for (const step of steps) {
      if (!step.description?.trim()) continue;
      const { rows: [s] } = await client.query(
        `INSERT INTO recipe_steps (recipe_id, step_number, title, description)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [recipe.id, stepNum++, step.title?.trim() || null, step.description.trim()]
      );
      savedSteps.push(s);
    }

    await client.query('COMMIT');
    success(res, { ...recipe, ingredients: savedIngredients, steps: savedSteps }, 201);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/recipes error:', err.message);
    fail(res, 'Failed to add recipe', 500);
  } finally {
    client.release();
  }
});

// ── SPA Fallback (Express 5 wildcard syntax) ───────────────────
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error Handling Middleware ───────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err.message);
  fail(res, 'Internal server error', 500);
});

// ── Start Server / Export for Vercel ────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
