-- 応対トレーニングAI（oyo-trainer）の業務テーブル。rbac_schema.sql（利用者=管理者/研修生）、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('manager'), ('trainee');

CREATE TABLE scenarios (
  id           INTEGER PRIMARY KEY,
  title        TEXT NOT NULL,
  difficulty   INTEGER NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 3),
  situation    TEXT NOT NULL,          -- お客様役の設定（誰が・何に困っていて・どんな口調か）。LLM への指示に使う
  opening_line TEXT NOT NULL,          -- 最初のお客様の発言（固定にして、開始時の LLM 費用を 0 にする）
  objective    TEXT NOT NULL,          -- 研修生に見せる達成目標
  rubric       TEXT NOT NULL CHECK (json_valid(rubric)),  -- 採点基準 [{id,label,description,weight}]
  max_turns    INTEGER NOT NULL DEFAULT 8 CHECK (max_turns BETWEEN 2 AND 30),
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  version      INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE manuals (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE training_sessions (  -- rbac_schema.sql の sessions（ログインセッション）とは別物
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id),
  scenario_id INTEGER NOT NULL REFERENCES scenarios (id),
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'scoring', 'done')),
  situation   TEXT NOT NULL,           -- 開始時点の内容を固定（途中でシナリオが編集されても、採点基準が変わらない）
  rubric      TEXT NOT NULL CHECK (json_valid(rubric)),
  max_turns   INTEGER NOT NULL,
  turn_count  INTEGER NOT NULL DEFAULT 0,  -- 研修生の発言数
  busy_until  TEXT,                    -- 応答生成中のロック（落ちても期限で解除される）
  result      TEXT CHECK (result IS NULL OR json_valid(result)),
  total_score INTEGER CHECK (total_score IS NULL OR total_score BETWEEN 0 AND 100),
  canary      TEXT NOT NULL,           -- システムプロンプトの漏えい検知用の合言葉
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ended_at    TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  CHECK (status <> 'done' OR (result IS NOT NULL AND total_score IS NOT NULL))
);
CREATE INDEX idx_training_user ON training_sessions (user_id, created_at);

CREATE TABLE turns (
  session_id INTEGER NOT NULL REFERENCES training_sessions (id) ON DELETE CASCADE,
  idx        INTEGER NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('trainee', 'customer')),
  text       TEXT NOT NULL,            -- 個人情報はマスク後の文字列を保存する
  masked     INTEGER NOT NULL DEFAULT 0,  -- マスクした個人情報の件数
  flagged    TEXT,                     -- 'prompt_leak' など
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (session_id, idx)
);

CREATE TABLE llm_usage (  -- LLM の利用量と費用。予算の判定・請求・原価管理に使う（メモリではなく DB に残す）
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users (id),
  session_id    INTEGER REFERENCES training_sessions (id),
  kind          TEXT NOT NULL CHECK (kind IN ('customer', 'score', 'advice')),
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cost_micro_usd INTEGER NOT NULL,     -- 1/100 万ドル単位の整数（小数の誤差を避ける）
  at            TEXT NOT NULL
);
CREATE INDEX idx_usage_user_at ON llm_usage (user_id, at);

CREATE TRIGGER scenarios_audit_update AFTER UPDATE ON scenarios BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('scenarios', NEW.id, 'update', json_object('title', OLD.title, 'rubric', json(OLD.rubric), 'active', OLD.active), json_object('title', NEW.title, 'rubric', json(NEW.rubric), 'active', NEW.active), (SELECT actor FROM app_context));
END;
CREATE TRIGGER manuals_audit_update AFTER UPDATE ON manuals BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('manuals', NEW.id, 'update', json_object('title', OLD.title), json_object('title', NEW.title), (SELECT actor FROM app_context));
END;
