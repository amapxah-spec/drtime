-- Configurable, specialty-specific encrypted clinical forms.
CREATE TABLE IF NOT EXISTS clinical_form_templates (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  fields_json TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id),
  updated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_clinical_forms_clinic_specialty
  ON clinical_form_templates(clinic_id, specialty, is_active, is_default);

ALTER TABLE clinical_notes ADD COLUMN form_template_id TEXT REFERENCES clinical_form_templates(id);
ALTER TABLE clinical_notes ADD COLUMN form_snapshot_json TEXT;

CREATE TABLE IF NOT EXISTS clinical_form_defaults (
  template_key TEXT PRIMARY KEY,
  fields_json TEXT NOT NULL
);
INSERT OR IGNORE INTO clinical_form_defaults (template_key, fields_json)
VALUES ('am1b', '[{"id":"visit_date","label":"Үзлэгийн огноо","type":"date","group":"Бүртгэлийн мэдээлэл","required":true},{"id":"registry_number","label":"Бүртгэлийн №","type":"text","group":"Бүртгэлийн мэдээлэл","required":false,"options":"","placeholder":"Дугаар"},{"id":"patient_full_name","label":"Эцэг /эх/-ийн нэр, өөрийн нэр","type":"text","group":"Өвчтөний мэдээлэл","required":true,"placeholder":"Өвчтөний овог, нэр","maxLength":160},{"id":"patient_phone","label":"Холбоо барих утас","type":"text","group":"Өвчтөний мэдээлэл","required":false,"placeholder":"8 оронтой утас","maxLength":8},{"id":"national_id","label":"Регистрийн дугаар","type":"text","group":"Өвчтөний мэдээлэл","required":false,"placeholder":"АА00000000","maxLength":10},{"id":"permanent_address","label":"Тогтмол хаяг","type":"textarea","group":"Өвчтөний мэдээлэл","required":false,"maxLength":500},{"id":"occupation","label":"Ажил, мэргэжил","type":"text","group":"Өвчтөний мэдээлэл","required":false,"maxLength":200},{"id":"education","label":"Боловсрол","type":"select","group":"Өвчтөний мэдээлэл","required":false,"options":["Боловсролгүй","Бага","Суурь","Бүрэн дунд","Техникийн болон мэргэжлийн","Тусгай дунд","Дээд"]},{"id":"workplace","label":"Ажлын газар","type":"text","group":"Өвчтөний мэдээлэл","required":false,"maxLength":200},{"id":"insurance_number","label":"ЭМД-ын дугаар","type":"text","group":"Өвчтөний мэдээлэл","required":false,"maxLength":40},{"id":"age","label":"Нас","type":"number","group":"Өвчтөний мэдээлэл","required":false},{"id":"gender","label":"Хүйс","type":"select","group":"Өвчтөний мэдээлэл","required":false,"options":["Эрэгтэй","Эмэгтэй"]},{"id":"visit_illness_first","label":"Өвчний учир амбулаторт — анх","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_illness_repeat","label":"Өвчний учир амбулаторт — давтан","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_preventive","label":"Урьдчилан сэргийлэх үзлэг","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_active_followup","label":"Идэвхтэй хяналтаар","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_home_round","label":"Гэрийн эргэлтээр","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_home_call","label":"Дуудлагаар гэрийн үзлэг","type":"checkbox","group":"Эмчийн үзлэг","required":false},{"id":"visit_type_code","label":"Үзлэгийн төрөл (Z00–Z40)","type":"text","group":"Онош, өвчлөл","required":false,"placeholder":"Z00–Z40","maxLength":30},{"id":"diagnosis","label":"Үндсэн онош (ӨОУА-10)","type":"textarea","group":"Онош, өвчлөл","required":false,"maxLength":1000},{"id":"diagnosisCode","label":"Оношийн код (ICD-10)","type":"text","group":"Онош, өвчлөл","required":false,"placeholder":"Жишээ: J06.9","maxLength":30},{"id":"disease_cause_icd10","label":"Өвчний шалтгаан (ӨОУА-10)","type":"textarea","group":"Онош, өвчлөл","required":false,"maxLength":1000},{"id":"disease_new","label":"Шинэ тохиолдол","type":"checkbox","group":"Өвчлөл","required":false},{"id":"disease_old","label":"Хуучин тохиолдол","type":"checkbox","group":"Өвчлөл","required":false},{"id":"temporary_disability","label":"Хөдөлмөрийн чадвар түр алдсан эсэх","type":"select","group":"Нэмэлт үзүүлэлт","required":false,"options":["Тийм (+)","Үгүй (-)"]},{"id":"disability_days","label":"Хөдөлмөрийн чадвар түр алдсан хоног","type":"number","group":"Нэмэлт үзүүлэлт","required":false},{"id":"violence_exposure","label":"Хүчирхийлэлд өртсөн эсэх","type":"select","group":"Нэмэлт үзүүлэлт","required":false,"options":["Тийм (+)","Үгүй (-)"]},{"id":"referral_higher_level","label":"Дээд шатлалд илгээсэн эсэх","type":"select","group":"Нэмэлт үзүүлэлт","required":false,"options":["Тийм (+)","Үгүй (-)"]},{"id":"complaint","label":"Зовуурь, өвчний өгүүлэмж","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"examination","label":"Бодит үзлэгийн тэмдэглэл","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"objective","label":"Объектив байдал, амин үзүүлэлт","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"tests","label":"Шинжилгээ, үр дүн","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"imaging","label":"Дүрс оношилгоо, дүгнэлт","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"treatment","label":"Хийгдсэн ажилбар, эмчилгээ","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"prescription","label":"Эмийн жор","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"advice","label":"Зөвлөмж","type":"textarea","group":"Дэлгэрэнгүй үзлэг","required":false},{"id":"followUp","label":"Дараагийн үзлэг, хяналтын хугацаа","type":"text","group":"Дэлгэрэнгүй үзлэг","required":false}]');

INSERT OR IGNORE INTO clinical_form_templates
  (id, clinic_id, title, specialty, description, fields_json, is_default, is_active, created_at, updated_at)
SELECT
  'clinical-am1b-' || c.id,
  c.id,
  'Эмчийн үзлэгийн бүртгэл — АМ-1Б',
  '',
  'Эрүүл мэндийн сайдын 2019.12.30-ны A/611 тушаалын 11 дүгээр хавсралтын суурь загвар. Эмнэлэг өөрийн хэрэглээнд тохируулан талбаруудыг засварлаж болно.',
  d.fields_json,
  1,
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM clinics c CROSS JOIN clinical_form_defaults d WHERE d.template_key = 'am1b';

CREATE TRIGGER IF NOT EXISTS trg_clinics_default_clinical_form
AFTER INSERT ON clinics
BEGIN
  INSERT OR IGNORE INTO clinical_form_templates
    (id, clinic_id, title, specialty, description, fields_json, is_default, is_active, created_at, updated_at)
  SELECT 'clinical-am1b-' || NEW.id, NEW.id, 'Эмчийн үзлэгийн бүртгэл — АМ-1Б', '',
    'Эрүүл мэндийн сайдын 2019.12.30-ны A/611 тушаалын 11 дүгээр хавсралтын суурь загвар.',
    fields_json, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM clinical_form_defaults WHERE template_key = 'am1b';
END;
