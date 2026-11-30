/** The Agreements board, with a card of To send opened from it drawn on top (30 Nov): the `@modal` slot. */
export default function AgreementsLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  return (
    <>
      {children}
      {modal}
    </>
  );
}
