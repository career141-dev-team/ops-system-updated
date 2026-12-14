import { getFilesBySubject } from "@/data/domains/files";

/** What is attached to a task: pictures shown, everything else a link. The file route checks who may open it. */
export async function TaskFiles({ taskId }: { taskId: string }) {
  const files = await getFilesBySubject("task", taskId);
  if (files.length === 0) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id}>
          <a href={"/api/files/" + f.id + "?inline=1"} target="_blank" className="t-small flex items-center gap-2 rounded-[10px] border border-rule bg-surface px-2.5 py-1.5 text-ink-2 hover:bg-sunk">
            {f.mime.startsWith("image/") && (
              // eslint-disable-next-line @next/next/no-img-element -- a private file behind sign-in, not an optimisable asset
              <img src={"/api/files/" + f.id + "?inline=1"} alt="" className="size-10 rounded-[6px] object-cover" />
            )}
            {f.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
