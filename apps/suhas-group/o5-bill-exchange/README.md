# O5 Bill Exchange

Integrated SUHAS GROUP module at `/apps/suhas-group/o5-bill-exchange/`.

- Opens from the O5 section beside O5 Barcode in the authenticated Group main menu.
- Uses the Group website origin and existing authentication gate.
- PDF identity extraction and Excel template update run in the browser; source files are not uploaded to a processing server.
- Employee Name and Employee/User ID are editable for cases where PDF text extraction cannot identify them reliably.
- The first version updates the template's known identity cells B2 and B3 and preserves the workbook template through ExcelJS.
- Expense-row extraction/mapping is not enabled yet; review expense lines in Excel before submission.
- Android wrapper source is included under `android-app`; it loads the same Group web origin and supports WebView file selection.
