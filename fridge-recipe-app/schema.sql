-- ============================================================
-- Fridge Recipe App — Database Schema
-- Created: 2026-04-29
-- ============================================================

DROP TABLE IF EXISTS recipe_steps CASCADE;
DROP TABLE IF EXISTS recipe_ingredients CASCADE;
DROP TABLE IF EXISTS recipes CASCADE;
DROP TABLE IF EXISTS ingredients CASCADE;

-- ------------------------------------------------------------
-- 1. ingredients
-- ------------------------------------------------------------
CREATE TABLE ingredients (
  id          SERIAL       PRIMARY KEY,
  name        VARCHAR(50)  NOT NULL,
  quantity    VARCHAR(30)  NOT NULL,
  location    VARCHAR(50)  NOT NULL,
  expiry_date DATE         NOT NULL,
  emoji       VARCHAR(10),
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 2. recipes
-- ------------------------------------------------------------
CREATE TABLE recipes (
  id          SERIAL       PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  description TEXT,
  cook_time   VARCHAR(20)  NOT NULL,
  difficulty  VARCHAR(10)  NOT NULL CHECK (difficulty IN ('쉬움', '보통', '어려움')),
  servings    SMALLINT     DEFAULT 2,
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 3. recipe_ingredients  (N:M junction)
-- ------------------------------------------------------------
CREATE TABLE recipe_ingredients (
  id              SERIAL      PRIMARY KEY,
  recipe_id       INT         NOT NULL REFERENCES recipes(id)     ON DELETE CASCADE,
  ingredient_id   INT                  REFERENCES ingredients(id) ON DELETE SET NULL,
  ingredient_name VARCHAR(50) NOT NULL,
  amount          VARCHAR(30),
  is_optional     BOOLEAN     DEFAULT FALSE
);

CREATE INDEX idx_ri_recipe     ON recipe_ingredients(recipe_id);
CREATE INDEX idx_ri_ingredient ON recipe_ingredients(ingredient_id);

-- ------------------------------------------------------------
-- 4. recipe_steps
-- ------------------------------------------------------------
CREATE TABLE recipe_steps (
  id          SERIAL       PRIMARY KEY,
  recipe_id   INT          NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  step_number SMALLINT     NOT NULL,
  title       VARCHAR(50),
  description TEXT         NOT NULL,
  UNIQUE (recipe_id, step_number)
);

CREATE INDEX idx_rs_recipe ON recipe_steps(recipe_id);

-- ------------------------------------------------------------
-- Demo Data — ingredients
-- ------------------------------------------------------------
INSERT INTO ingredients (name, quantity, location, expiry_date, emoji) VALUES
  ('달걀',     '10개',  '냉장실 문칸',   '2026-05-15', '🥚'),
  ('우유',     '1L',    '냉장실 1단',    '2026-05-03', '🥛'),
  ('당근',     '3개',   '냉장실 야채칸', '2026-05-10', '🥕'),
  ('두부',     '2모',   '냉장실 2단',    '2026-05-01', '🧈'),
  ('김치',     '500g',  '냉동실',        '2026-12-31', '🥬'),
  ('대파',     '2대',   '냉장실 야채칸', '2026-05-07', '🧅'),
  ('돼지고기', '300g',  '냉동실',        '2026-06-20', '🥩'),
  ('양파',     '2개',   '냉장실 야채칸', '2026-05-20', '🧅'),
  ('간장',     '200ml', '냉장실 문칸',   '2027-01-10', '🫙'),
  ('버섯',     '100g',  '냉장실 2단',    '2026-05-02', '🍄');

-- ------------------------------------------------------------
-- Demo Data — recipes
-- ------------------------------------------------------------
INSERT INTO recipes (name, description, cook_time, difficulty, servings) VALUES
  ('두부김치찌개',
   '매콤하고 깊은 맛의 김치찌개에 부드러운 두부와 달걀을 넣어 영양까지 챙긴 한 그릇 요리입니다.',
   '20분', '쉬움', 2),
  ('김치 당근 달걀 볶음밥',
   '냉장고 속 재료로 간단하게 만드는 영양 만점 볶음밥입니다.',
   '15분', '쉬움', 2),
  ('돼지고기 버섯 볶음',
   '간장 양념에 볶은 돼지고기와 버섯의 감칠맛이 일품인 밥도둑 반찬입니다.',
   '20분', '보통', 2);

-- ------------------------------------------------------------
-- Demo Data — recipe_ingredients
-- ------------------------------------------------------------
INSERT INTO recipe_ingredients (recipe_id, ingredient_id, ingredient_name, amount) VALUES
  -- 두부김치찌개
  (1,  5, '김치',     '200g'),
  (1,  4, '두부',     '1/2모'),
  (1,  1, '달걀',     '1개'),
  -- 김치 당근 달걀 볶음밥
  (2,  5, '김치',     '150g'),
  (2,  1, '달걀',     '2개'),
  (2,  3, '당근',     '1/2개'),
  -- 돼지고기 버섯 볶음
  (3,  7, '돼지고기', '300g'),
  (3, 10, '버섯',     '100g'),
  (3,  8, '양파',     '1개'),
  (3,  6, '대파',     '1대'),
  (3,  9, '간장',     '2큰술');

-- ------------------------------------------------------------
-- Demo Data — recipe_steps
-- ------------------------------------------------------------
INSERT INTO recipe_steps (recipe_id, step_number, title, description) VALUES
  -- 두부김치찌개 (6단계)
  (1, 1, '김치 볶기',  '냄비에 참기름을 두르고 김치를 중불에서 2~3분 볶아 신맛을 날린다.'),
  (1, 2, '육수 붓기',  '물(또는 육수) 300ml를 넣고 끓인다.'),
  (1, 3, '양념 추가',  '고춧가루, 국간장, 다진 마늘을 넣고 잘 섞는다.'),
  (1, 4, '두부 추가',  '두부를 큼직하게 썰어 넣고 5분간 중불로 끓인다.'),
  (1, 5, '달걀 추가',  '달걀을 냄비 가장자리에 깨뜨려 넣고 반숙으로 익힌다.'),
  (1, 6, '마무리',     '대파를 얹고 불을 끈다.'),

  -- 김치 당근 달걀 볶음밥 (7단계)
  (2, 1, '재료 준비',  '김치는 잘게 썰고, 당근은 작은 주사위 모양으로 썬다.'),
  (2, 2, '당근 볶기',  '달군 팬에 식용유를 두르고 당근을 중불에서 2분 볶는다.'),
  (2, 3, '김치 볶기',  '당근이 어느 정도 익으면 김치를 넣고 함께 1~2분 볶는다.'),
  (2, 4, '밥 추가',    '밥을 넣고 주걱으로 잘 풀어가며 볶는다.'),
  (2, 5, '간장 추가',  '간장 1큰술을 넣고 골고루 볶아 색을 낸다.'),
  (2, 6, '달걀 추가',  '볶음밥을 팬 한쪽으로 밀고 빈 공간에 달걀을 깨뜨려 스크램블 한 뒤 볶음밥과 섞는다.'),
  (2, 7, '마무리',     '참기름을 두르고 소금·후추로 간을 맞춘 뒤 대파를 올린다.'),

  -- 돼지고기 버섯 볶음 (6단계)
  (3, 1, '재료 준비',  '돼지고기는 한입 크기로 썰고, 버섯과 양파는 먹기 좋게 썬다. 대파는 어슷 썬다.'),
  (3, 2, '양념 만들기','간장 2큰술, 고춧가루, 다진 마늘, 설탕, 후추를 섞어 양념장을 만든다.'),
  (3, 3, '고기 재우기','돼지고기에 양념장의 절반을 넣어 5분간 재운다.'),
  (3, 4, '볶기',       '달군 팬에 식용유를 두르고 재운 고기를 센 불에서 3분 볶는다.'),
  (3, 5, '채소 추가',  '양파와 버섯을 넣고 나머지 양념을 넣어 2~3분 더 볶는다.'),
  (3, 6, '마무리',     '대파를 넣고 참기름을 두른 뒤 30초 볶아 불을 끈다.');
