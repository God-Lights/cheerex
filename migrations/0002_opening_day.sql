-- 응원은 이적일 다음에 오는 개막일 23:59:59(KST)에 마감한다.
CREATE TABLE openings (
  date TEXT PRIMARY KEY
);
INSERT INTO openings (date) VALUES ('2027-03-27');

ALTER TABLE transfers ADD COLUMN contract TEXT NOT NULL DEFAULT '';
ALTER TABLE comments ADD COLUMN color INTEGER NOT NULL DEFAULT 0;

-- 253402300799999 은 "개막일 미정"(마감 없음).
UPDATE transfers SET closes_at = COALESCE(
  (SELECT CAST(strftime('%s', o.date || ' 14:59:59') AS INTEGER) * 1000 + 999
   FROM openings o WHERE o.date > transfers.transfer_date ORDER BY o.date LIMIT 1),
  253402300799999
);

-- 이미 올라온 쪽지는 전처럼 색이 섞여 보이게 한다.
UPDATE comments SET color = id % 5;
