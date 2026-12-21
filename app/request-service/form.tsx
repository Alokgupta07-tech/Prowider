"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { enquiry, type Input } from "@/lib/validation";
import { api } from "@/lib/client";
import { ArrowRight, CircleCheck } from "lucide-react";
export default function Form({ service }: { service: number }) {
  const [result, set] = useState<{ id: string; status: string }>();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Input>({
    resolver: zodResolver(enquiry),
    defaultValues: { service },
  });
  if (result)
    return (
      <section role="status" className="panel stack">
        <CircleCheck size={32} color="#067647" />
        <h2>Enquiry received</h2>
        <p>
          {result.status === "pending"
            ? "Your request is waiting for provider availability."
            : "Your enquiry has been assigned to three providers."}
        </p>
        <small>Reference</small>
        <code>{result.id}</code>
        <button
          onClick={() => {
            reset();
            set(undefined);
          }}
        >
          Submit another enquiry
        </button>
      </section>
    );
  return (
    <form
      className="panel stack"
      noValidate
      onSubmit={handleSubmit(async (data) => {
        try {
          set(await api("leads", data));
        } catch (e) {
          setError("root", { message: (e as Error).message });
        }
      })}
    >
      {(["name", "mobile", "city"] as const).map((key, i) => (
        <label key={key}>
          {["Full name", "Mobile number", "City"][i]}
          <input
            autoComplete={["name", "tel", "address-level2"][i]}
            type={i === 1 ? "tel" : "text"}
            placeholder={
              ["Your name", "10-digit mobile number", "Your city"][i]
            }
            {...register(key)}
          />
          <b role="alert">{errors[key]?.message}</b>
        </label>
      ))}
      <label>
        Service type
        <select {...register("service", { valueAsNumber: true })}>
          <option value={0}>Choose a service</option>
          {[1, 2, 3].map((i) => (
            <option key={i} value={i}>
              Service {i}
            </option>
          ))}
        </select>
        <b role="alert">{errors.service?.message}</b>
      </label>
      <label>
        Requirement
        <textarea
          maxLength={1000}
          rows={4}
          placeholder="Describe your request, timeline and preferences…"
          {...register("description")}
        />
        <b role="alert">{errors.description?.message}</b>
      </label>
      <b role="alert">{errors.root?.message}</b>
      <button disabled={isSubmitting} className="primary">
        {isSubmitting ? "Sending…" : "Submit enquiry"} <ArrowRight />
      </button>
    </form>
  );
}
