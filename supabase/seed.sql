-- =============================================================================
-- Scripd DEMO seed. Every patient, doctor, clinic, pharmacy, phone number and
-- registration number here is fictional. Medicines are real generics with
-- plain-language purposes; doses are illustrative, not medical advice.
--
-- Re-runnable: wipes all Scripd data and demo logins, then regenerates the
-- demo relative to today (IST). Reset the hosted demo with:
--   select scripd_private.seed_demo();
-- Demo PIN for every login: 123456
-- =============================================================================

-- Demo login. On Supabase this creates a real email/password user; in the
-- test database (no auth.identities) it only inserts the id.
create or replace function scripd_private.seed_mk_user(p_email text) returns uuid
language plpgsql set search_path = '' as $f$
declare v uuid := gen_random_uuid();
begin
  if to_regclass('auth.identities') is null then
    insert into auth.users (id, email) values (v, p_email);
    return v;
  end if;
  execute $q$
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token, is_sso_user, is_anonymous)
    values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2,
      extensions.crypt('123456', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"demo":true}'::jsonb, now(), now(),
      '', '', '', '', '', '', '', '', false, false)
  $q$ using v, p_email;
  execute $q$
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), $1, $1::text,
      jsonb_build_object('sub', $1::text, 'email', $2, 'email_verified', true), 'email', now(), now(), now())
  $q$ using v, p_email;
  return v;
end $f$;

-- One prescription line as JSON, resolving the formulary id by generic name + strength.
create or replace function scripd_private.seed_line(
  p_generic text, p_strength text, p_dose text, m numeric, a numeric, n numeric,
  p_food text, p_days integer, p_instr text default null, p_sos boolean default false
) returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object(
    'medicine_id', (select id from public.medicines where generic = p_generic and strength = p_strength),
    'name', p_generic, 'strength', p_strength, 'dose', p_dose,
    'morning', m, 'afternoon', a, 'night', n, 'sos', p_sos, 'food', p_food, 'days', p_days, 'instructions', p_instr)
$f$;

create or replace function scripd_private.seed_rx(
  p_code text, p_patient uuid, p_doctor uuid, p_issued date, p_dx text, p_advice text, p_tests text[],
  p_fu date, p_fu_note text, p_items jsonb, p_received boolean
) returns uuid language plpgsql set search_path = '' as $f$
declare d public.doctors; c public.clinics; v uuid;
begin
  select * into d from public.doctors where id = p_doctor;
  select * into c from public.clinics where id = d.clinic_id;
  insert into public.prescriptions (code, patient_id, doctor_id, clinic_id, doctor_name, doctor_meta, clinic_name, issued_on,
    diagnosis, advice, tests, follow_up_on, follow_up_note, source, verified, received_at, created_at)
  values (coalesce(p_code, scripd_private.new_code()), p_patient, d.id, c.id, d.name, d.qualification || ' · Reg. ' || d.reg_no, c.name, p_issued,
    p_dx, p_advice, p_tests, p_fu, p_fu_note, 'e_rx', true,
    case when p_received then (p_issued + time '11:20') at time zone 'Asia/Kolkata' end,
    (p_issued + time '10:45') at time zone 'Asia/Kolkata')
  returning id into v;
  perform scripd_private.insert_items(v, p_items, p_issued);
  return v;
end $f$;

-- Logs every scheduled dose of a prescription from its start until yesterday,
-- except the (date offset from start, slot) pairs listed in p_missed.
create or replace function scripd_private.seed_adherence(p_rx uuid, p_missed text[] default '{}') returns void
language plpgsql set search_path = '' as $f$
declare it public.prescription_items; d date; s text; v_today date := scripd_private.today();
begin
  for it in select * from public.prescription_items where rx_id = p_rx loop
    d := it.start_on;
    while d < v_today and (it.end_on is null or d <= it.end_on) loop
      foreach s in array array['morning','afternoon','night'] loop
        continue when (s = 'morning' and it.morning = 0) or (s = 'afternoon' and it.afternoon = 0) or (s = 'night' and it.night = 0);
        continue when ((d - it.start_on)::text || ':' || s) = any (p_missed);
        insert into public.dose_logs (patient_id, item_id, dose_on, slot, status, logged_at)
        select r.patient_id, it.id, d, s, 'taken',
               (d + case s when 'morning' then time '08:10' when 'afternoon' then time '13:20' else time '21:05' end) at time zone 'Asia/Kolkata'
        from public.prescriptions r where r.id = p_rx;
      end loop;
      d := d + 1;
    end loop;
  end loop;
end $f$;

create or replace function scripd_private.seed_dispense_all(p_rx uuid, p_pharmacy uuid, p_at timestamptz) returns void
language sql set search_path = '' as $f$
  insert into public.dispensations (rx_id, item_id, pharmacy_id, qty, dispensed_at)
  select i.rx_id, i.id, p_pharmacy, least(scripd_private.line_total(i), 90), p_at
  from public.prescription_items i where i.rx_id = p_rx
$f$;

create or replace function scripd_private.seed_demo() returns jsonb
language plpgsql set search_path = '' as $seed$
declare
  t      date := scripd_private.today();
  cl_kongu uuid := gen_random_uuid();
  cl_kids  uuid := gen_random_uuid();
  dr_meen  uuid := gen_random_uuid();
  dr_kart  uuid := gen_random_uuid();
  ph_kum   uuid := gen_random_uuid();
  ph_sak   uuid := gen_random_uuid();
  ph_amm   uuid := gen_random_uuid();
  p_lak    uuid := gen_random_uuid();
  p_arun   uuid := gen_random_uuid();
  p_kavin  uuid := gen_random_uuid();
  p_fat    uuid := gen_random_uuid();
  p_ravi   uuid := gen_random_uuid();
  rx       uuid;
  u        uuid;
  L        jsonb;
begin
  perform set_config('scripd.seeding', 'on', true);

  -- ---------------------------------------------------------------- wipe
  delete from public.profiles;
  delete from public.demo_accounts;
  delete from auth.users where email like '%@scripd.example';
  delete from public.dose_logs;
  delete from public.dispensations;
  delete from public.pharmacy_orders;
  delete from public.prescription_items;
  delete from public.prescriptions;
  delete from public.patients;
  delete from public.doctors;
  delete from public.clinics;
  delete from public.pharmacies;
  delete from public.medicines;

  -- ---------------------------------------------------------------- formulary (generic names)
  insert into public.medicines (generic, strength, form, purpose, cautions) values
  ('Metformin', '500 mg', 'tablet', 'Lowers blood sugar in type 2 diabetes.', 'Take with or right after food to avoid stomach upset.'),
  ('Glimepiride', '1 mg', 'tablet', 'Helps your body release insulin to lower blood sugar.', 'Can cause low sugar. Do not skip meals; keep a sweet handy.'),
  ('Amlodipine', '5 mg', 'tablet', 'Lowers blood pressure.', 'May cause mild ankle swelling.'),
  ('Telmisartan', '40 mg', 'tablet', 'Lowers blood pressure and protects the kidneys.', 'Get up slowly if you feel dizzy.'),
  ('Atorvastatin', '10 mg', 'tablet', 'Lowers cholesterol to protect the heart.', 'Tell your doctor about unexplained muscle pain.'),
  ('Paracetamol', '500 mg', 'tablet', 'Reduces fever and pain.', 'No more than 4 doses in 24 hours. Avoid alcohol.'),
  ('Paracetamol', '650 mg', 'tablet', 'Reduces fever and pain.', 'Keep at least 6 hours between doses. No more than 4 in 24 hours.'),
  ('Paracetamol', '120 mg/5 ml', 'syrup', 'Reduces fever and pain in children.', 'Use the measuring cup. Dose depends on the child''s weight.'),
  ('Ibuprofen', '400 mg', 'tablet', 'Relieves pain, swelling and fever.', 'Take after food. Avoid if you have stomach ulcers.'),
  ('Azithromycin', '500 mg', 'tablet', 'Antibiotic that treats bacterial infections.', 'Finish the full course even if you feel better.'),
  ('Amoxicillin', '500 mg', 'capsule', 'Antibiotic that treats bacterial infections.', 'Finish the full course. Not for people allergic to penicillin.'),
  ('Amoxicillin', '250 mg/5 ml', 'syrup', 'Antibiotic for infections in children.', 'Shake well. Finish the full course. Not for penicillin allergy.'),
  ('Amoxicillin + Clavulanic acid', '625 mg', 'tablet', 'Stronger antibiotic for bacterial infections.', 'Take at the start of a meal. Not for penicillin allergy.'),
  ('Pantoprazole', '40 mg', 'tablet', 'Reduces stomach acid and protects the stomach.', 'Take 30 minutes before food.'),
  ('Ondansetron', '4 mg', 'tablet', 'Stops nausea and vomiting.', null),
  ('Cetirizine', '10 mg', 'tablet', 'Relieves sneezing, runny nose, itching and allergy.', 'May cause drowsiness. Avoid driving if sleepy.'),
  ('Levocetirizine', '5 mg', 'tablet', 'Relieves sneezing, runny nose, itching and allergy.', 'May cause drowsiness.'),
  ('Montelukast', '10 mg', 'tablet', 'Prevents asthma attacks and allergy symptoms.', null),
  ('Levothyroxine', '50 mcg', 'tablet', 'Replaces thyroid hormone your body is not making enough of.', 'Empty stomach: 30 minutes before tea, coffee or food.'),
  ('Budesonide + Formoterol', '200/6 mcg', 'inhaler', 'Controls asthma every day (the preventer).', 'Rinse your mouth with water after each use.'),
  ('Salbutamol', '100 mcg', 'inhaler', 'Quick relief when breathless or wheezing (the reliever).', 'If you need it more than 3 times a week, tell your doctor.'),
  ('Ambroxol', '30 mg/5 ml', 'syrup', 'Loosens mucus to ease a wet cough.', null),
  ('Xylometazoline', '0.05%', 'drops', 'Clears a blocked nose.', 'Do not use for more than 5-7 days.'),
  ('Aceclofenac + Paracetamol', '100/325 mg', 'tablet', 'Relieves pain and swelling.', 'Take after food. Avoid with kidney disease or stomach ulcers.'),
  ('Thiocolchicoside', '4 mg', 'tablet', 'Relaxes tight, painful muscles.', null),
  ('Diclofenac', '1%', 'gel', 'Pain-relief gel to rub on the painful area.', 'Do not apply on broken skin. Wash hands after use.'),
  ('Oral rehydration salts', '21.8 g', 'sachet', 'Replaces water and salts lost in fever, vomiting or loose motions.', 'Mix one sachet in 1 litre of clean drinking water.'),
  ('Ferrous sulphate + Folic acid', '100/0.5 mg', 'tablet', 'Treats and prevents anaemia (low haemoglobin).', 'May darken stools; that is harmless.'),
  ('Calcium + Vitamin D3', '500 mg/250 IU', 'tablet', 'Keeps bones strong.', null),
  ('Chlorhexidine', '0.2%', 'mouthwash', 'Antiseptic mouthwash for throat and gum infections.', 'Gargle and spit. Do not swallow.');

  -- ---------------------------------------------------------------- places (Tiruppur, demo)
  insert into public.clinics (id, name, address, phone, hours, lat, lng) values
  (cl_kongu, 'Kongu Family Clinic', '112 Avinashi Road, Tiruppur 641602', '+91 421 400 1001', 'Mon-Sat 9 AM-1 PM, 5-9 PM', 11.10782, 77.34318),
  (cl_kids,  'Tiruppur Children''s Clinic', '45 Kamaraj Road, Tiruppur 641604', '+91 421 400 1002', 'Mon-Sat 10 AM-2 PM, 6-9 PM', 11.10121, 77.33684);

  insert into public.doctors (id, clinic_id, name, qualification, specialty, reg_no) values
  (dr_meen, cl_kongu, 'Dr. A. Meenakshi', 'MBBS, MD (General Medicine)', 'General physician', 'TNMC 84521'),
  (dr_kart, cl_kids,  'Dr. R. Karthik',   'MBBS, DCH', 'Paediatrician', 'TNMC 90316');

  insert into public.pharmacies (id, name, address, phone, hours, lat, lng, delivery_radius_km) values
  (ph_kum, 'Sri Kumaran Medicals', '28 Kumaran Road, Tiruppur 641601', '+91 421 400 2001', '8 AM-10 PM, all days', 11.11012, 77.34623, 5),
  (ph_sak, 'Sakthi Pharmacy',      '9 Palladam Road, Tiruppur 641604', '+91 421 400 2002', '8 AM-11 PM, all days', 11.10583, 77.33811, 4),
  (ph_amm, 'Amman Medicals',       '61 Mangalam Road, Tiruppur 641604', '+91 421 400 2003', '9 AM-9 PM, closed Sun', 11.09622, 77.35204, 3);

  -- ---------------------------------------------------------------- patients
  insert into public.patients (id, name, sex, birth_year, phone, blood_group, allergies, conditions,
    emergency_name, emergency_phone, caregiver_note, home_address, home_lat, home_lng) values
  (p_lak,   'Lakshmi Sundaram', 'F', 1968, '+91 90000 11207', 'B+', '{}', '{Type 2 diabetes,Hypertension}',
            'Vignesh (son)', '+91 90000 55120', null, '14 Kumaran Nagar 2nd Street, Tiruppur', 11.11294, 77.34887),
  (p_arun,  'Arun Prakash', 'M', 1994, '+91 90000 44718', 'O+', '{Penicillin}', '{}',
            'Divya (wife)', '+91 90000 44719', null, '7/22 Kongu Main Road, Tiruppur', 11.10412, 77.33978),
  (p_kavin, 'Kavin Murugan', 'M', 2020, '+91 90000 68315', 'A+', '{}', '{}',
            'Selvi Murugan (mother)', '+91 90000 68315', 'Child, age 6. Managed by his mother, Selvi.', '3 Velan Street, Tiruppur', 11.09934, 77.34112),
  (p_fat,   'Fatima Begum', 'F', 1955, '+91 90000 20931', 'O-', '{Aspirin}', '{Asthma,Hypothyroidism}',
            'Imran (son)', '+91 90000 20932', null, '22 Bazaar Street, Tiruppur', 11.10663, 77.35021),
  (p_ravi,  'Ravi Chandran', 'M', 1980, '+91 90000 30114', null, '{}', '{}',
            null, null, null, null, null, null);

  -- ---------------------------------------------------------------- prescriptions
  -- Arun: issued today at the clinic, not yet opened. The demo's main moment: scan the slip.
  perform scripd_private.seed_rx('ARUN4FVR', p_arun, dr_meen, t,
    'Acute pharyngitis (throat infection) with fever',
    'Warm salt-water gargles 3 times a day. Drink at least 3 litres of fluids. Rest for 2 days. Come back at once if you have difficulty swallowing or breathing.',
    '{Complete blood count (CBC)}', t + 5, 'Review if throat pain or fever continues. Bring the CBC report.',
    jsonb_build_array(
      scripd_private.seed_line('Azithromycin', '500 mg', '1 tablet', 1, 0, 0, 'before', 3, 'One hour before breakfast. Chosen because of penicillin allergy.'),
      scripd_private.seed_line('Paracetamol', '650 mg', '1 tablet', 1, 1, 1, 'after', 3, 'Keep at least 6 hours between doses.'),
      scripd_private.seed_line('Pantoprazole', '40 mg', '1 tablet', 1, 0, 0, 'before', 5, '30 minutes before breakfast.'),
      scripd_private.seed_line('Cetirizine', '10 mg', '1 tablet', 0, 0, 1, 'after', 5, null),
      scripd_private.seed_line('Chlorhexidine', '0.2%', '10 ml gargle', 1, 0, 1, 'after', 5, 'Gargle for 30 seconds and spit. Do not swallow.')
    ), false);

  -- Lakshmi: long-term diabetes + BP, day 13 of 30, good adherence with two missed days.
  rx := scripd_private.seed_rx('LKSM3DBT', p_lak, dr_meen, t - 12,
    'Type 2 diabetes mellitus; hypertension (review)',
    'Walk 30 minutes every day. Avoid sweets, rice at night and fried food. Check fasting sugar twice a week and note it down.',
    '{HbA1c,Fasting lipid profile,Serum creatinine}', t + 18, 'Bring the three test reports and your sugar notebook.',
    jsonb_build_array(
      scripd_private.seed_line('Metformin', '500 mg', '1 tablet', 1, 0, 1, 'after', 30, null),
      scripd_private.seed_line('Glimepiride', '1 mg', '1 tablet', 1, 0, 0, 'before', 30, '15 minutes before breakfast. Do not skip breakfast.'),
      scripd_private.seed_line('Amlodipine', '5 mg', '1 tablet', 1, 0, 0, 'after', 30, null),
      scripd_private.seed_line('Atorvastatin', '10 mg', '1 tablet', 0, 0, 1, 'after', 30, null)
    ), true);
  perform scripd_private.seed_adherence(rx, '{4:morning,4:night,9:night}');
  perform scripd_private.seed_dispense_all(rx, ph_kum, ((t - 12) + time '17:40') at time zone 'Asia/Kolkata');
  insert into public.pharmacy_orders (code, rx_id, patient_id, pharmacy_id, mode, deliver_digipin, deliver_lat, deliver_lng, deliver_address, status, placed_at, updated_at)
  select 'ORLK7Q2M', rx, p_lak, ph_kum, 'delivery', home_digipin, home_lat, home_lng, home_address, 'delivered',
         ((t - 12) + time '11:30') at time zone 'Asia/Kolkata', ((t - 12) + time '18:25') at time zone 'Asia/Kolkata'
  from public.patients where id = p_lak;

  -- Lakshmi: an older, finished course (history).
  rx := scripd_private.seed_rx(null, p_lak, dr_meen, t - 74, 'Acute bronchitis',
    'Steam inhalation twice a day. Warm fluids.', '{}', null, null,
    jsonb_build_array(
      scripd_private.seed_line('Amoxicillin', '500 mg', '1 capsule', 1, 1, 1, 'after', 5, null),
      scripd_private.seed_line('Ambroxol', '30 mg/5 ml', '10 ml', 1, 1, 1, 'after', 5, null),
      scripd_private.seed_line('Paracetamol', '650 mg', '1 tablet', 0, 0, 0, 'after', 5, 'Only if fever is above 100°F.', true)
    ), true);
  perform scripd_private.seed_adherence(rx, '{2:afternoon}');

  -- Kavin (child): ear infection, day 3 of 7, picked up from Sakthi Pharmacy.
  rx := scripd_private.seed_rx('KAVN7AMX', p_kavin, dr_kart, t - 2, 'Acute otitis media (middle-ear infection)',
    'Give the medicines with milk or food. Keep the ear dry while bathing. Do not put oil or drops in the ear.',
    '{}', t + 5, 'Ear check after the antibiotic course.',
    jsonb_build_array(
      scripd_private.seed_line('Amoxicillin', '250 mg/5 ml', '5 ml', 1, 1, 1, 'after', 7, 'Shake well. Keep in the fridge after mixing.'),
      scripd_private.seed_line('Paracetamol', '120 mg/5 ml', '7.5 ml', 0, 0, 0, 'after', 5, 'Only if fever is above 100°F. At most 4 doses a day.', true),
      scripd_private.seed_line('Xylometazoline', '0.05%', '1 drop each nostril', 1, 0, 1, 'any', 5, null)
    ), true);
  perform scripd_private.seed_adherence(rx);
  insert into public.dose_logs (patient_id, item_id, dose_on, slot, status, logged_at)
  select p_kavin, id, t - 2, 'sos', 'taken', ((t - 2) + time '22:40') at time zone 'Asia/Kolkata'
  from public.prescription_items where rx_id = rx and sos;
  perform scripd_private.seed_dispense_all(rx, ph_sak, ((t - 2) + time '12:10') at time zone 'Asia/Kolkata');
  insert into public.pharmacy_orders (code, rx_id, patient_id, pharmacy_id, mode, status, placed_at, updated_at)
  values ('ORKV3P9X', rx, p_kavin, ph_sak, 'pickup', 'picked_up',
          ((t - 2) + time '11:40') at time zone 'Asia/Kolkata', ((t - 2) + time '12:15') at time zone 'Asia/Kolkata');

  -- Fatima: asthma + thyroid. The 30-day lines have ended, the thyroid tablet continues,
  -- the follow-up is 3 days overdue, and a thyroid refill is waiting at Sri Kumaran.
  rx := scripd_private.seed_rx('FTMA9THY', p_fat, dr_meen, t - 33, 'Bronchial asthma; hypothyroidism',
    'Rinse your mouth after the preventer inhaler. Always carry the reliever inhaler. Avoid dust and smoke.',
    '{Thyroid stimulating hormone (TSH)}', t - 3, 'Review asthma control and the TSH report.',
    jsonb_build_array(
      scripd_private.seed_line('Levothyroxine', '50 mcg', '1 tablet', 1, 0, 0, 'empty', null, 'On waking, 30 minutes before tea or breakfast.'),
      scripd_private.seed_line('Budesonide + Formoterol', '200/6 mcg', '2 puffs', 1, 0, 1, 'any', 30, 'Rinse mouth after use.'),
      scripd_private.seed_line('Montelukast', '10 mg', '1 tablet', 0, 0, 1, 'after', 30, null),
      scripd_private.seed_line('Salbutamol', '100 mcg', '2 puffs', 0, 0, 0, 'any', null, 'When breathless or wheezing.', true)
    ), true);
  perform scripd_private.seed_adherence(rx, '{3:night,11:morning,17:night,26:night}');
  perform scripd_private.seed_dispense_all(rx, ph_kum, ((t - 33) + time '18:05') at time zone 'Asia/Kolkata');
  insert into public.pharmacy_orders (code, rx_id, patient_id, pharmacy_id, mode, deliver_digipin, deliver_lat, deliver_lng, deliver_address, status, placed_at, updated_at)
  select 'ORFT4W8N', rx, p_fat, ph_kum, 'delivery', home_digipin, home_lat, home_lng, home_address, 'placed',
         now() - interval '25 minutes', now() - interval '25 minutes'
  from public.patients where id = p_fat;

  -- Ravi: back pain, pickup order packed and waiting at Sri Kumaran. No home DIGIPIN yet.
  rx := scripd_private.seed_rx('RVCH6BKP', p_ravi, dr_meen, t - 1, 'Low back pain (muscular strain)',
    'Hot fomentation for 15 minutes twice a day. Avoid lifting heavy weights for 2 weeks. Do the back-extension exercises shown.',
    '{}', null, null,
    jsonb_build_array(
      scripd_private.seed_line('Aceclofenac + Paracetamol', '100/325 mg', '1 tablet', 1, 0, 1, 'after', 5, null),
      scripd_private.seed_line('Thiocolchicoside', '4 mg', '1 tablet', 1, 0, 1, 'after', 5, null),
      scripd_private.seed_line('Diclofenac', '1%', 'Apply a thin layer', 1, 1, 1, 'any', 7, 'Rub gently on the lower back.')
    ), true);
  perform scripd_private.seed_adherence(rx);
  perform scripd_private.seed_dispense_all(rx, ph_kum, now() - interval '50 minutes');
  insert into public.pharmacy_orders (code, rx_id, patient_id, pharmacy_id, mode, status, placed_at, updated_at)
  values ('ORRV2H5K', rx, p_ravi, ph_kum, 'pickup', 'packed', now() - interval '70 minutes', now() - interval '50 minutes');

  -- ---------------------------------------------------------------- demo logins
  u := scripd_private.seed_mk_user('arun@scripd.example');
  insert into public.profiles (user_id, role, display_name, patient_id) values (u, 'patient', 'Arun Prakash', p_arun);
  u := scripd_private.seed_mk_user('lakshmi@scripd.example');
  insert into public.profiles (user_id, role, display_name, patient_id) values (u, 'patient', 'Lakshmi Sundaram', p_lak);
  u := scripd_private.seed_mk_user('kavin@scripd.example');
  insert into public.profiles (user_id, role, display_name, patient_id) values (u, 'patient', 'Selvi (for Kavin)', p_kavin);
  u := scripd_private.seed_mk_user('fatima@scripd.example');
  insert into public.profiles (user_id, role, display_name, patient_id) values (u, 'patient', 'Fatima Begum', p_fat);
  u := scripd_private.seed_mk_user('ravi@scripd.example');
  insert into public.profiles (user_id, role, display_name, patient_id) values (u, 'patient', 'Ravi Chandran', p_ravi);
  u := scripd_private.seed_mk_user('meenakshi@scripd.example');
  insert into public.profiles (user_id, role, display_name, doctor_id) values (u, 'doctor', 'Dr. A. Meenakshi', dr_meen);
  u := scripd_private.seed_mk_user('karthik@scripd.example');
  insert into public.profiles (user_id, role, display_name, doctor_id) values (u, 'doctor', 'Dr. R. Karthik', dr_kart);
  u := scripd_private.seed_mk_user('kumaran@scripd.example');
  insert into public.profiles (user_id, role, display_name, pharmacy_id) values (u, 'pharmacy', 'Sri Kumaran Medicals', ph_kum);
  u := scripd_private.seed_mk_user('sakthi@scripd.example');
  insert into public.profiles (user_id, role, display_name, pharmacy_id) values (u, 'pharmacy', 'Sakthi Pharmacy', ph_sak);
  u := scripd_private.seed_mk_user('amman@scripd.example');
  insert into public.profiles (user_id, role, display_name, pharmacy_id) values (u, 'pharmacy', 'Amman Medicals', ph_amm);

  insert into public.demo_accounts (email, role, label, hint, sort) values
  ('arun@scripd.example',      'patient',  'Arun Prakash',          'New prescription from today: scan the slip', 1),
  ('lakshmi@scripd.example',   'patient',  'Lakshmi Sundaram',      'Diabetes and BP: 4 daily medicines, day 13 of 30', 2),
  ('kavin@scripd.example',     'patient',  'Kavin Murugan (child)', 'Signed in as his mother, Selvi: ear infection syrup', 3),
  ('fatima@scripd.example',    'patient',  'Fatima Begum',          'Asthma and thyroid: follow-up overdue', 4),
  ('ravi@scripd.example',      'patient',  'Ravi Chandran',         'No home DIGIPIN set yet', 5),
  ('meenakshi@scripd.example', 'doctor',   'Dr. A. Meenakshi',      'General physician, Kongu Family Clinic', 1),
  ('karthik@scripd.example',   'doctor',   'Dr. R. Karthik',        'Paediatrician, Tiruppur Children''s Clinic', 2),
  ('kumaran@scripd.example',   'pharmacy', 'Sri Kumaran Medicals',  'A delivery and a pickup waiting', 1),
  ('sakthi@scripd.example',    'pharmacy', 'Sakthi Pharmacy',       'Palladam Road, delivers within 4 km', 2),
  ('amman@scripd.example',     'pharmacy', 'Amman Medicals',        'Mangalam Road, delivers within 3 km', 3);

  return jsonb_build_object(
    'prescriptions', (select count(*) from public.prescriptions),
    'items', (select count(*) from public.prescription_items),
    'dose_logs', (select count(*) from public.dose_logs),
    'orders', (select count(*) from public.pharmacy_orders),
    'logins', (select count(*) from public.profiles));
end $seed$;

revoke execute on function scripd_private.seed_demo() from public, anon, authenticated;
revoke execute on function scripd_private.seed_mk_user(text) from public, anon, authenticated;
revoke execute on function scripd_private.seed_rx(text, uuid, uuid, date, text, text, text[], date, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function scripd_private.seed_adherence(uuid, text[]) from public, anon, authenticated;
revoke execute on function scripd_private.seed_dispense_all(uuid, uuid, timestamptz) from public, anon, authenticated;

select scripd_private.seed_demo();
