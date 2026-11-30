import { deleteSubmission } from "@/actions/forms";
import type { FormAnswer } from "@/lib/page/form";

export type Submission = {
  id: string;
  formName: string;
  pageTitle: string;
  data: unknown;
  createdAt: Date;
};

const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Stockholm",
});

/** Answers sent with the Formulär block, newest first, each with a delete button. */
export function FormAnswers({ submissions }: { submissions: Submission[] }) {
  if (submissions.length === 0) {
    return (
      <p className="text-sm text-zinc-400">
        Inga svar än. Lägg till ett Formulär-block i editorn och publicera, så hamnar svaren här.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {submissions.map((submission) => {
        const answers = Array.isArray(submission.data) ? (submission.data as FormAnswer[]) : [];
        return (
          <li key={submission.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold">
                {submission.formName}
                <span className="font-normal text-zinc-400"> · {submission.pageTitle}</span>
              </p>
              <div className="flex items-center gap-3">
                <time dateTime={submission.createdAt.toISOString()} className="text-xs text-zinc-400">
                  {dateFormat.format(submission.createdAt)}
                </time>
                <form action={deleteSubmission.bind(null, submission.id)}>
                  <button type="submit" className="rounded-md px-2 py-1 text-xs font-medium text-red-300 hover:bg-red-500/10">
                    Ta bort
                  </button>
                </form>
              </div>
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,10rem)_1fr]">
              {answers.map((answer, index) => (
                <div key={index} className="contents">
                  <dt className="text-zinc-400">{answer.label}</dt>
                  <dd className="break-words whitespace-pre-wrap text-zinc-100">{answer.value || "–"}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
