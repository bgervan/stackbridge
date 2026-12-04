/** The open steps as all-day calendar events (.ics), for Google Calendar, Outlook or Apple Calendar. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const body = await exportPathCalendar(userId)
  setResponseHeaders(event, {
    'content-type': 'text/calendar; charset=utf-8',
    'content-disposition': 'attachment; filename="learning-path.ics"',
  })
  return body
})
