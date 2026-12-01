# Certificate artwork

`qaroo-certificate.jpg` is the QAROO certificate design (A4 landscape): the
QAROO logo at the top, the "CERTIFICATE" title, the award badge, the
signature and the red company seal. It comes from the certificate generator
(`certgen`), which rendered it from `ONLINE_CERTIFICATE_workfile.psd` with the
editable text layers removed; here it is 2480 x 1754 pixels (about 212 dpi),
JPEG, so each PDF stays near 0.5 MB.

`src/server/pdf/certificate.ts` draws it as the page background and writes the
certificate's own text on top: the type line ("OF INTERNSHIP"), the name, the
sentence, the issue date, and the reference with its verification QR code. The
text positions are the PSD layer positions certgen used, in millimetres.

It is read from here when the server runs from source, and embedded into the
server bundle by `scripts/build.mjs` for production. It is deliberately not in
`public/`: the design carries a real signature and seal.

To change the design, replace the file with a new export of the same size and
proportions (297 x 210 mm), and check the text positions in
`src/server/pdf/certificate.ts` against it.

The default bill signature, `../branding/signature-seal.png`, is the authorised
signatory's signature over the round company stamp, with the paper made
transparent. An image uploaded in Settings > Receipts replaces it.
