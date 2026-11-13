import { useId } from "react";
import { FormField } from "./FormField";

const destinations = [
  ["Hyderabad", "Telangana"],
  ["Warangal", "Telangana"],
  ["Hanamkonda", "Telangana"],
  ["Jangaon", "Telangana"],
  ["Siddipet", "Telangana"],
  ["Karimnagar", "Telangana"],
  ["Nizamabad", "Telangana"],
  ["Khammam", "Telangana"],
  ["Secunderabad", "Telangana"],
  ["Coorg", "Karnataka"],
  ["Madikeri", "Karnataka"],
  ["Bengaluru", "Karnataka"],
  ["Mysuru", "Karnataka"],
  ["Chikkamagaluru", "Karnataka"],
  ["Gokarna", "Karnataka"],
  ["Mumbai", "Maharashtra"],
  ["Pune", "Maharashtra"],
  ["Lonavala", "Maharashtra"],
  ["Alibaug", "Maharashtra"],
  ["Nashik", "Maharashtra"],
  ["Mahabaleshwar", "Maharashtra"],
  ["Panaji", "Goa"],
  ["Calangute", "Goa"],
  ["Candolim", "Goa"],
  ["Jaipur", "Rajasthan"],
  ["Udaipur", "Rajasthan"],
  ["Jodhpur", "Rajasthan"],
  ["Manali", "Himachal Pradesh"],
  ["Shimla", "Himachal Pradesh"],
  ["Dharamshala", "Himachal Pradesh"],
  ["Rishikesh", "Uttarakhand"],
  ["Nainital", "Uttarakhand"],
  ["Mussoorie", "Uttarakhand"],
  ["Kochi", "Kerala"],
  ["Munnar", "Kerala"],
  ["Wayanad", "Kerala"],
  ["Alappuzha", "Kerala"],
  ["Chennai", "Tamil Nadu"],
  ["Ooty", "Tamil Nadu"],
  ["Kodaikanal", "Tamil Nadu"],
  ["Visakhapatnam", "Andhra Pradesh"],
  ["Vijayawada", "Andhra Pradesh"],
  ["Tirupati", "Andhra Pradesh"],
  ["New Delhi", "Delhi"],
  ["Kolkata", "West Bengal"],
  ["Darjeeling", "West Bengal"],
  ["Ahmedabad", "Gujarat"],
  ["Agra", "Uttar Pradesh"],
  ["Varanasi", "Uttar Pradesh"],
  ["Amritsar", "Punjab"],
  ["Srinagar", "Jammu and Kashmir"],
  ["Leh", "Ladakh"],
  ["Puducherry", "Puducherry"],
  ["Shillong", "Meghalaya"],
  ["Gangtok", "Sikkim"],
] as const;

const states = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
].sort();

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:ring-2 focus:ring-[#1b2e4b]/10";

export default function HostLocationFields({
  city,
  state,
  onChange,
}: {
  city: string;
  state: string;
  onChange: (value: { city?: string; state?: string }) => void;
}) {
  const id = useId();
  return (
    <>
      <FormField
        id={`${id}-city`}
        label="City *"
        hint="Choose a suggested destination or enter your city."
      >
        <input
          id={`${id}-city`}
          required
          value={city}
          list={`${id}-cities`}
          autoComplete="off"
          placeholder="e.g. Coorg"
          className={inputClass}
          onChange={(event) => {
            const value = event.target.value;
            const match = destinations.find(
              ([name]) => name.toLowerCase() === value.trim().toLowerCase(),
            );
            onChange(match ? { city: value, state: match[1] } : { city: value });
          }}
        />
        <datalist id={`${id}-cities`}>
          {destinations.map(([name, region]) => (
            <option key={name} value={name} label={region} />
          ))}
        </datalist>
      </FormField>
      <FormField
        id={`${id}-state`}
        label="State *"
        hint="State fills automatically for suggested destinations."
      >
        <input
          id={`${id}-state`}
          required
          value={state}
          list={`${id}-states`}
          autoComplete="off"
          placeholder="Start typing a state"
          className={inputClass}
          onChange={(event) => onChange({ state: event.target.value })}
        />
        <datalist id={`${id}-states`}>
          {states.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </FormField>
    </>
  );
}
