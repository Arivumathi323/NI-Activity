import type { Gender, Qualification, ServiceType, Title } from "@nis-activity/shared";

export type StateRow = { id: number; name: string; name_ta: string | null };
export type DistrictRow = { id: number; state_id: number; name: string; name_ta: string | null };

export type Person = {
  id: string;
  reg_code: string;
  register_number: string;
  full_name: string;
  title: Title;
  gender: Gender;
  qualification: Qualification;
  age: number;
  phone: string;
  work_email: string;
  service_type: ServiceType;
  service_other: string | null;
  state_id: number;
  district_id: number;
  taluk_village: string;
  photo_path: string;
  is_demo: boolean;
  created_at: string;
};

export const PERSON_COLUMNS =
  "id,reg_code,register_number,full_name,title,gender,qualification,age,phone,work_email,service_type,service_other,state_id,district_id,taluk_village,photo_path,is_demo,created_at";

export type Filters = {
  state_id?: number;
  district_id?: number;
  taluk_village?: string;
  taluk_contains?: string;
  qualifications?: Qualification[];
  service_type?: ServiceType;
  gender?: Gender;
  age_min?: number;
  age_max?: number;
  since?: string;
  search?: string;
};

export type CountRow = { key: string; label: string; n: number };
export type Summary = { total: number; today: number; last_7_days: number; states: number; districts: number; demo: number };
