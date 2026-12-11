-- ANZ C&F ERP — MySQL 8.x Master Reference Seeder (anz_cnf_erp)
USE `anz_cnf_erp`;
SET NAMES utf8mb4;

-- 1. Bangladesh Ports Master
INSERT IGNORE INTO ports (code, name, port_type) VALUES
  ('BDCGP', 'Chattogram Port', 'Seaport'),
  ('BDMGL', 'Mongla Port', 'Seaport'),
  ('BDPYR', 'Payra Port', 'Seaport'),
  ('BDBNP', 'Benapole Land Port', 'Land Port'),
  ('BDDAC', 'Hazrat Shahjalal Int. Airport (Dhaka)', 'Airport'),
  ('BDKML', 'Kamalapur ICD', 'ICD'),
  ('BDPGN', 'Pangaon ICT', 'ICD');

-- 2. Bangladesh Customs Houses
INSERT IGNORE INTO customs_offices (code, name, office_type, district) VALUES
  ('301', 'Custom House Chattogram', 'Seaport', 'Chattogram'),
  ('101', 'Custom House Dhaka', 'Airport', 'Dhaka'),
  ('601', 'Custom House Benapole', 'Land Customs Station', 'Jashore'),
  ('501', 'Custom House Mongla', 'Seaport', 'Bagerhat'),
  ('102', 'Custom House ICD Kamalapur', 'ICD', 'Dhaka'),
  ('103', 'Custom House Pangaon', 'ICD', 'Dhaka');

-- 3. 10-Step Import & 9-Step Export Workflow Definitions
INSERT IGNORE INTO job_statuses (tenant_id, job_type, step_number, code, label_en, label_bn) VALUES
  (NULL, 'Import', 1,  'IMP_01', 'Job Opening & Client Authorization', 'জব ওপেনিং ও ক্লায়েন্ট অনুমোদন'),
  (NULL, 'Import', 2,  'IMP_02', 'LC, Invoice, Packing List, B/L Collection', 'এলসি, ইনভয়েস, প্যাকিং লিস্ট ও বি/এল সংগ্রহ'),
  (NULL, 'Import', 3,  'IMP_03', 'IGM & Manifest Reference', 'আইজিএম ও ম্যানিফেস্ট রেফারেন্স'),
  (NULL, 'Import', 4,  'IMP_04', 'Bill of Entry Preparation', 'বিল অব এন্ট্রি প্রস্তুতকরণ'),
  (NULL, 'Import', 5,  'IMP_05', 'Customs Assessment & Duty', 'কাস্টমস অ্যাসেসমেন্ট ও শুল্ক'),
  (NULL, 'Import', 6,  'IMP_06', 'Examination & Customs Release', 'পরীক্ষণ ও কাস্টমস রিলিজ'),
  (NULL, 'Import', 7,  'IMP_07', 'Port Charges & Delivery Order', 'বন্দর চার্জ ও ডেলিভারি অর্ডার'),
  (NULL, 'Import', 8,  'IMP_08', 'Container Delivery', 'কন্টেইনার ডেলিভারি'),
  (NULL, 'Import', 9,  'IMP_09', 'Client Billing & Payment', 'ক্লায়েন্ট বিলিং ও পেমেন্ট'),
  (NULL, 'Import', 10, 'IMP_10', 'Job Closing & Profit/Loss', 'জব ক্লোজিং ও লাভ-ক্ষতি'),
  (NULL, 'Export', 1,  'EXP_01', 'Export Job Opening', 'রপ্তানি জব ওপেনিং'),
  (NULL, 'Export', 2,  'EXP_02', 'Export Authorization & LC/Contract', 'রপ্তানি অনুমোদন ও এলসি/চুক্তি'),
  (NULL, 'Export', 3,  'EXP_03', 'Invoice & Packing List', 'ইনভয়েস ও প্যাকিং লিস্ট'),
  (NULL, 'Export', 4,  'EXP_04', 'Shipping Bill / Export Declaration', 'শিপিং বিল / বিল অব এক্সপোর্ট'),
  (NULL, 'Export', 5,  'EXP_05', 'Customs Examination & Approval', 'কাস্টমস পরীক্ষণ ও অনুমোদন'),
  (NULL, 'Export', 6,  'EXP_06', 'Stuffing & Shipment', 'স্টাফিং ও শিপমেন্ট'),
  (NULL, 'Export', 7,  'EXP_07', 'Export Document Completion', 'রপ্তানি ডকুমেন্ট সম্পন্ন'),
  (NULL, 'Export', 8,  'EXP_08', 'Client Billing & Payment', 'ক্লায়েন্ট বিলিং ও পেমেন্ট'),
  (NULL, 'Export', 9,  'EXP_09', 'Job Closing & Profit/Loss', 'জব ক্লোজিং ও লাভ-ক্ষতি');

-- 4. Configurable SaaS Subscription Plans
INSERT IGNORE INTO subscription_plans (code, name, description, monthly_price_bdt, annual_price_bdt, max_users, max_jobs, storage_quota_mb, document_upload_limit, enabled_modules) VALUES
  ('basic', 'Basic', 'Independent C&F agents', 4500.00, 48000.00, 5, 120, 2048, 500, JSON_ARRAY('M02','M04','M05','M06','M07','M13')),
  ('standard', 'Standard', 'Growing Chattogram & Dhaka agencies', 9500.00, 102000.00, 15, 500, 10240, 2500, JSON_ARRAY('M02','M03','M04','M05','M06','M07','M08','M09','M10','M12','M13','M14','M16')),
  ('professional', 'Professional', 'Full multi-port C&F ERP', 18500.00, 198000.00, 40, 2000, 51200, 10000, JSON_ARRAY('M02','M03','M04','M05','M06','M07','M08','M09','M10','M11','M12','M13','M14','M15','M16','M17','M18')),
  ('enterprise', 'Enterprise', 'Corporate C&F groups', 35000.00, 378000.00, 200, 25000, 204800, 100000, JSON_ARRAY('M01','M02','M03','M04','M05','M06','M07','M08','M09','M10','M11','M12','M13','M14','M15','M16','M17','M18'));
