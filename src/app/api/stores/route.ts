export async function GET() {
  const stores = [
    {
      id: 1,
      name: "STX Main Store",
      address: "Shop #12, Tech Plaza, Main Boulevard, Lahore",
      phone: "+92-300-0000000",
      hours: "Mon–Sat: 10am – 9pm, Sun: 12pm – 7pm",
      mapUrl: "https://maps.google.com/?q=Lahore",
    },
    {
      id: 2,
      name: "STX Karachi Branch",
      address: "Unit 5, Digital Mall, Shahrah-e-Faisal, Karachi",
      phone: "+92-300-1111111",
      hours: "Mon–Sat: 11am – 9pm",
      mapUrl: "https://maps.google.com/?q=Karachi",
    },
    {
      id: 3,
      name: "STX Islamabad Branch",
      address: "F-7 Markaz, Shop 8, Blue Area, Islamabad",
      phone: "+92-300-2222222",
      hours: "Mon–Sat: 10am – 8pm",
      mapUrl: "https://maps.google.com/?q=Islamabad",
    },
  ];
  return Response.json({ stores });
}
