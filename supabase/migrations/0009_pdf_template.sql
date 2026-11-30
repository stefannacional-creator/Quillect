-- 0009_pdf_template: the PDF template a user chose for a document (QUI-033). Safe to run again.
-- Null means automatic: the template follows the document's style and type.
alter table documents add column if not exists pdf_template text;
