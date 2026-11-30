/** The Enquiries board, with an enquiry opened from it drawn on top (30 Nov): the `@modal` slot. */
export default function LeadsLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  return (
    <>
      {children}
      {modal}
    </>
  );
}
