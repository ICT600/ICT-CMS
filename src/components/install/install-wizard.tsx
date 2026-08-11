"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import {
  checkRequirementsAction,
  runInstallAction,
  testConnectionAction,
  type ConnectionResult,
  type InstallResult,
  type RequirementsResult,
} from "@/app/install/actions";
import { Field, inputClassName } from "@/components/ui/form";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";

/**
 * The installation wizard.
 *
 * All state lives here and is submitted in one go at the end. The alternative
 * — an installer session on the server — would mean inventing a store, and a
 * place to keep a database password, for a flow that lasts two minutes and
 * happens once.
 *
 * Nothing is written until **Install** is pressed. Every step before it is
 * either a question or a read-only check, so backing out at any point leaves
 * the machine exactly as it was found.
 */

const STEPS = [
  "Welcome",
  "Database",
  "Site",
  "Administrator",
  "AI",
  "Install",
] as const;

export function InstallWizard({
  models,
  defaultModel,
}: {
  models: readonly { value: string; label: string }[];
  defaultModel: string;
}) {
  const [step, setStep] = useState(0);

  const [requirements, setRequirements] = useState<RequirementsResult | null>(null);
  const [checking, startCheck] = useTransition();

  const [database, setDatabase] = useState({
    host: "localhost",
    port: "5432",
    database: "ictcms",
    user: "postgres",
    password: "",
  });
  const [connection, setConnection] = useState<ConnectionResult | null>(null);
  const [testing, startTest] = useTransition();

  const [site, setSite] = useState({ name: "", url: "" });
  const [admin, setAdmin] = useState({ name: "", email: "", password: "" });
  const [ai, setAi] = useState({ model: defaultModel, apiKey: "" });

  const [result, setResult] = useState<InstallResult | null>(null);
  const [installing, startInstall] = useTransition();

  useEffect(() => {
    startCheck(async () => setRequirements(await checkRequirementsAction()));
  }, []);

  // A connection proved with one set of credentials says nothing about
  // another, so editing any field invalidates the result.
  function editDatabase(field: keyof typeof database, value: string) {
    setDatabase((current) => ({ ...current, [field]: value }));
    setConnection(null);
  }

  if (result?.ok) return <Done steps={result.steps} />;

  return (
    <div>
      <ol className="mb-8 flex flex-wrap gap-x-2 gap-y-1 text-xs">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={
              index === step
                ? "font-semibold text-neutral-900"
                : index < step
                  ? "text-neutral-500"
                  : "text-neutral-300"
            }
          >
            {index > 0 ? <span className="mr-2 text-neutral-300">›</span> : null}
            {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <Section
          title="Before we start"
          description="A quick check that this machine can run the CMS."
        >
          {checking || !requirements ? (
            <p className="text-sm text-neutral-500">Checking…</p>
          ) : (
            <>
              <ul className="space-y-2.5">
                {requirements.requirements.map((item) => (
                  <li key={item.label} className="flex items-start gap-2.5 text-sm">
                    <span
                      className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${
                        item.ok
                          ? "bg-green-600"
                          : item.advisory
                            ? "bg-amber-500"
                            : "bg-red-600"
                      }`}
                    >
                      {item.ok ? "✓" : "!"}
                    </span>
                    <span>
                      <span className="font-medium text-neutral-800">
                        {item.label}
                      </span>{" "}
                      <span className="text-neutral-500">{item.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>

              {!requirements.satisfied ? (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  Fix the items above, then reload this page.
                </p>
              ) : null}
            </>
          )}

          <Nav
            onNext={() => setStep(1)}
            nextDisabled={!requirements?.satisfied}
            nextLabel="Start"
          />
        </Section>
      ) : null}

      {step === 1 ? (
        <Section
          title="Database"
          description="An empty PostgreSQL database, created in advance. The installer fills it in; it will not create it for you."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Host" htmlFor="db-host">
              <input
                id="db-host"
                value={database.host}
                onChange={(e) => editDatabase("host", e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Port" htmlFor="db-port">
              <input
                id="db-port"
                inputMode="numeric"
                value={database.port}
                onChange={(e) => editDatabase("port", e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>

          <Field label="Database name" htmlFor="db-name">
            <input
              id="db-name"
              value={database.database}
              onChange={(e) => editDatabase("database", e.target.value)}
              className={inputClassName}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="User" htmlFor="db-user">
              <input
                id="db-user"
                autoComplete="off"
                value={database.user}
                onChange={(e) => editDatabase("user", e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field
              label="Password"
              htmlFor="db-password"
              hint="Special characters are fine — they are encoded for you."
            >
              <input
                id="db-password"
                type="password"
                autoComplete="off"
                value={database.password}
                onChange={(e) => editDatabase("password", e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={() =>
                startTest(async () => setConnection(await testConnectionAction(database)))
              }
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60"
            >
              {testing ? "Testing…" : "Test connection"}
            </button>
            {connection ? (
              <span
                role="status"
                className={`text-sm ${connection.ok ? "text-green-700" : "text-red-700"}`}
              >
                {connection.message}
              </span>
            ) : null}
          </div>

          <Nav
            onBack={() => setStep(0)}
            onNext={() => setStep(2)}
            nextDisabled={!connection?.ok}
            hint={
              connection?.ok
                ? undefined
                : "The connection has to succeed before you can continue."
            }
          />
        </Section>
      ) : null}

      {step === 2 ? (
        <Section title="Your website" description="Both can be changed later in Settings.">
          <Field label="Website name" htmlFor="site-name">
            <input
              id="site-name"
              value={site.name}
              onChange={(e) => setSite({ ...site, name: e.target.value })}
              placeholder="Acme Freight"
              className={inputClassName}
            />
          </Field>

          <Field
            label="Website URL"
            htmlFor="site-url"
            hint="Optional. Where the finished site will live, e.g. https://example.com."
          >
            <input
              id="site-url"
              value={site.url}
              onChange={(e) => setSite({ ...site, url: e.target.value })}
              placeholder="https://example.com"
              className={`${inputClassName} font-mono`}
            />
          </Field>

          <Nav
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
            nextDisabled={site.name.trim().length === 0}
          />
        </Section>
      ) : null}

      {step === 3 ? (
        <Section
          title="Your account"
          description="The first administrator. You can add more once you are signed in."
        >
          <Field label="Name" htmlFor="admin-name" hint="Optional.">
            <input
              id="admin-name"
              value={admin.name}
              onChange={(e) => setAdmin({ ...admin, name: e.target.value })}
              className={inputClassName}
            />
          </Field>

          <Field label="Email" htmlFor="admin-email">
            <input
              id="admin-email"
              type="email"
              autoComplete="off"
              value={admin.email}
              onChange={(e) => setAdmin({ ...admin, email: e.target.value })}
              className={inputClassName}
            />
          </Field>

          <Field
            label="Password"
            htmlFor="admin-password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters. Length matters more than symbols.`}
          >
            <input
              id="admin-password"
              type="password"
              autoComplete="new-password"
              value={admin.password}
              onChange={(e) => setAdmin({ ...admin, password: e.target.value })}
              className={inputClassName}
            />
          </Field>

          <Nav
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
            nextDisabled={
              admin.email.trim().length === 0 ||
              admin.password.length < MIN_PASSWORD_LENGTH
            }
          />
        </Section>
      ) : null}

      {step === 4 ? (
        <Section
          title="AI (optional)"
          description="The CMS installs and works without this. You can add a key later in Settings → AI."
        >
          <Field label="Model" htmlFor="ai-model">
            <select
              id="ai-model"
              value={ai.model}
              onChange={(e) => setAi({ ...ai, model: e.target.value })}
              className={inputClassName}
            >
              {models.map((model) => (
                <option key={model.value} value={model.value}>
                  {model.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Anthropic API key"
            htmlFor="ai-key"
            hint="From console.anthropic.com. Stored in your own database, never sent to the browser."
          >
            <input
              id="ai-key"
              type="password"
              autoComplete="off"
              value={ai.apiKey}
              onChange={(e) => setAi({ ...ai, apiKey: e.target.value })}
              placeholder="sk-ant-…  (leave blank to skip)"
              className={`${inputClassName} font-mono`}
            />
          </Field>

          <Nav onBack={() => setStep(3)} onNext={() => setStep(5)} nextLabel="Continue" />
        </Section>
      ) : null}

      {step === 5 ? (
        <Section
          title="Ready to install"
          description="Nothing has been written yet. This is the first step that changes anything."
        >
          <dl className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm">
            <Summary label="Database" value={`${database.database} on ${database.host}:${database.port}`} />
            <Summary label="Website" value={site.name} />
            <Summary label="Administrator" value={admin.email} />
            <Summary label="AI key" value={ai.apiKey ? "provided" : "skipped"} />
          </dl>

          {result && !result.ok ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
            >
              <p className="font-medium">Installation stopped.</p>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">
                {result.message}
              </pre>
              <p className="mt-2 text-xs">
                Nothing is locked — fix the problem and press Install again.
              </p>
            </div>
          ) : null}

          {result ? <StepList steps={result.steps} /> : null}

          <Nav
            onBack={() => setStep(4)}
            onNext={() =>
              startInstall(async () =>
                setResult(
                  await runInstallAction({ database, site, admin, ai })
                )
              )
            }
            nextDisabled={installing}
            nextLabel={installing ? "Installing…" : "Install"}
          />
        </Section>
      ) : null}
    </div>
  );
}

function Done({ steps }: { steps: InstallResult["steps"] }) {
  return (
    <div>
      <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
        Installed
      </h2>
      <StepList steps={steps} />

      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
        <p className="font-medium">One last step: restart the server.</p>
        <p className="mt-1">
          Node reads its configuration once, at startup, so the running process
          cannot see the database settings that were just written. Stop it and
          start it again:
        </p>
        <pre className="mt-2 rounded bg-white/70 px-2.5 py-1.5 font-mono text-xs">
          npm start
        </pre>
        <p className="mt-2 text-xs">
          Everything is already saved — this only affects the process, not your
          data.
        </p>
      </div>

      <Link
        href="/login"
        className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
      >
        Sign in
      </Link>
    </div>
  );
}

function StepList({ steps }: { steps: InstallResult["steps"] }) {
  if (steps.length === 0) return null;

  return (
    <ul className="mt-4 space-y-2">
      {steps.map((step) => (
        <li key={step.label} className="flex items-start gap-2.5 text-sm">
          <span
            className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${
              step.status === "done"
                ? "bg-green-600"
                : step.status === "skipped"
                  ? "bg-neutral-300"
                  : "bg-red-600"
            }`}
          >
            {step.status === "done" ? "✓" : step.status === "skipped" ? "–" : "!"}
          </span>
          <span>
            <span className="text-neutral-800">{step.label}</span>
            {step.detail ? (
              <span className="block text-xs text-neutral-500">{step.detail}</span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="truncate text-neutral-800">{value}</dd>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
          {title}
        </h2>
        <p className="mt-1 text-sm text-neutral-500">{description}</p>
      </div>
      {children}
    </div>
  );
}

function Nav({
  onBack,
  onNext,
  nextDisabled,
  nextLabel = "Continue",
  hint,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  nextLabel?: string;
  hint?: string;
}) {
  return (
    <div className="border-t border-neutral-200 pt-5">
      <div className="flex items-center gap-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Back
          </button>
        ) : null}
        <button
          type="button"
          onClick={onNext}
          disabled={nextDisabled}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {nextLabel}
        </button>
      </div>
      {hint && nextDisabled ? (
        <p className="mt-2 text-xs text-neutral-500">{hint}</p>
      ) : null}
    </div>
  );
}
