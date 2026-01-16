import React, { useState, useEffect, useRef } from 'react';
import { 
  Calendar, ChevronLeft, ChevronRight, MapPin, Monitor, Users, Info, 
  Clock, CheckCircle, XCircle, User, FileText, CalendarDays, Trash2, 
  PlusCircle, AlertCircle, AlertTriangle, Building2, Search, Book, 
  Phone, Briefcase, Loader2, WifiOff, Wifi, Save, RefreshCw, Edit,
  Sparkles, FileSearch, Printer, BarChart3
} from 'lucide-react';

// --- KONFIGURASI SUMBER DATA ---
// Pastikan skrip Google Apps Script anda telah di-deploy sebagai Web App dengan akses "Anyone"
const GOOGLE_SHEET_API_URL = "https://script.google.com/macros/s/AKfycbzJ8HOmFHYMZbQcanTbU6FZhjjH3YnD8MzRMfkOhCiTLb99sz34C1Cj_t2mv6eHv47p/exec"; 
const GOOGLE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/1jGw56Lf0_INVEG0jiM8inG0i9zA0LrEwZ48k1LRjL9E/export?format=csv";

// --- KONFIGURASI GEMINI API ---
const apiKey = ""; // API Key akan diisi secara automatik oleh persekitaran

// --- DATA STRUKTUR ---
const LOCATIONS = {
  'PPD Kulim Bandar Baharu': [
    'Dewan Transformasi',
    'Bilik Aspirasi Minda',
    'Anjung Sinergi, SPb'
  ],
  'PKG Sungai Ular': [
    'Bilik 1 (Al-Farabi)',
    'Bilik 2 (Al-Jabbar)',
    'Studio Digital'
  ],
  'PKG Kulim': ['Bilik Seminar 1', 'Studio Digital'],
  'PKG Padang Serai': ['Bilik Seminar 1', 'Studio Digital'],
  'PKG Serdang': ['Bilik Seminar 1', 'Studio Digital'],
  'PKG Bandar Baharu': ['Bilik Seminar 1', 'Studio Digital']
};

const PUBLIC_HOLIDAYS = {
  '2026-01-17': 'Israk Mikraj',
  '2026-02-01': 'Hari Thaipusam',
  '2026-02-17': 'Tahun Baru Cina (Hari 1)',
  '2026-02-18': 'Tahun Baru Cina (Hari 2)',
  '2026-02-19': 'Awal Ramadan',
  '2026-03-21': 'Hari Raya Aidilfitri (Hari 1)',
  '2026-03-22': 'Hari Raya Aidilfitri (Hari 2)',
  '2026-03-23': 'Cuti Tambahan Aidilfitri',
  '2026-05-01': 'Hari Pekerja',
  '2026-05-03': 'Cuti Gantian Kedah',
  '2026-05-27': 'Hari Raya Haji (Hari 1)',
  '2026-05-28': 'Hari Raya Haji (Hari 2)',
  '2026-06-01': 'Hari Keputeraan YDP Agong',
  '2026-06-17': 'Awal Muharram',
  '2026-06-21': 'Hari Keputeraan Sultan Kedah',
  '2026-08-25': 'Maulidur Rasul',
  '2026-08-31': 'Hari Kebangsaan',
  '2026-09-16': 'Hari Malaysia',
  '2026-11-08': 'Deepavali',
  '2026-12-25': 'Hari Krismas',
  '2026-12-27': 'Cuti Gantian Kedah'
};

const INITIAL_BOOKINGS = [];

export default function App() {
  const [selectedLocation, setSelectedLocation] = useState('PPD Kulim Bandar Baharu');
  const [selectedRoom, setSelectedRoom] = useState(LOCATIONS['PPD Kulim Bandar Baharu'][0]);
  const [currentDate, setCurrentDate] = useState(new Date(2026, 0, 1)); 
  
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS);
  const [officerData, setOfficerData] = useState([]);
  
  const deletedIdsRef = useRef(new Set());
  
  const [isLoadingOfficers, setIsLoadingOfficers] = useState(false);
  const [isRefreshingBookings, setIsRefreshingBookings] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [apiError, setApiError] = useState(false);

  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);

  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showListModal, setShowListModal] = useState(false);
  const [showDirectoryModal, setShowDirectoryModal] = useState(false); 
  // New Modals
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);

  const [selectedDateStr, setSelectedDateStr] = useState('');
  const [currentTimestamp, setCurrentTimestamp] = useState('');
  const [deleteId, setDeleteId] = useState(null); 
  
  const [logoError, setLogoError] = useState(false); 
  const [filteredOfficers, setFilteredOfficers] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [directorySearch, setDirectorySearch] = useState(''); 

  const [formName, setFormName] = useState('');
  const [formPosition, setFormPosition] = useState(''); 
  const [formPurpose, setFormPurpose] = useState('');
  const [formStartTime, setFormStartTime] = useState('');
  const [formEndTime, setFormEndTime] = useState('');
  const [formParticipants, setFormParticipants] = useState('');
  const [formError, setFormError] = useState(''); 

  // --- STATE UNTUK AI FEATURES ---
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiAnalysisResult, setAiAnalysisResult] = useState('');
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);

  // --- HELPER: FORMAT TIME DISPLAY (STRICT RAW EXTRACT) ---
  const formatTimeDisplay = (timeString) => {
    if (!timeString) return "";
    let str = String(timeString).trim();

    const match = str.match(/(?:T|^)(\d{2}:\d{2})/);

    if (match) {
        let timePart = match[1];
        const [h, m] = timePart.split(':');
        return `${h.padStart(2, '0')}:${m}`;
    }

    return str.substring(0, 5);
  };

  // --- AI FUNCTION: FORMALIZE TEXT ---
  const handleAiFormalize = async () => {
    if (!formPurpose || formPurpose.length < 3) {
      alert("Sila masukkan draf tujuan ringkas dahulu.");
      return;
    }
    
    setIsAiGenerating(true);
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Anda adalah pembantu tadbir kerajaan Malaysia yang pakar. Sila murnikan teks tujuan tempahan berikut menjadi ayat rasmi Bahasa Melayu (Formal/Baku) yang sesuai, profesional, dan lengkap untuk rekod jabatan kerajaan. 
              
              Teks Asal: "${formPurpose}"
              
              Hanya berikan ayat yang telah dimurnikan tanpa sebarang penjelasan tambahan.`
            }]
          }]
        })
      });

      const data = await response.json();
      const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (generatedText) {
        setFormPurpose(generatedText.trim());
      }
    } catch (error) {
      console.error("AI Error:", error);
      alert("Gagal menghubungi pembantu AI. Sila cuba lagi.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // --- AI FUNCTION: MONTHLY ANALYSIS ---
  const handleMonthlyAnalysis = async () => {
    // 1. Filter bookings for current month & room
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();
    
    const monthlyBookings = bookings.filter(b => {
      if (b.location !== selectedLocation || b.room !== selectedRoom) return false;
      const bDate = new Date(b.date);
      return bDate.getMonth() === currentMonth && bDate.getFullYear() === currentYear;
    });

    if (monthlyBookings.length === 0) {
      alert(`Tiada rekod tempahan untuk ${selectedRoom} pada bulan ini untuk dianalisis.`);
      return;
    }

    setIsAiAnalyzing(true);
    setShowAnalysisModal(true);
    setAiAnalysisResult(''); // Clear previous

    const bookingListText = monthlyBookings.map((b, i) => 
        `${i+1}. ${b.date} (${b.startTime}-${b.endTime}): ${b.purpose}`
    ).join('\n');

    const monthName = currentDate.toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' });

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `Anda adalah penganalisis data fasiliti. Berikan analisis ringkas tetapi padat dalam Bahasa Melayu untuk penggunaan fasiliti "${selectedRoom}" bagi bulan ${monthName}.
                
                Data Tempahan:
                ${bookingListText}
                
                Sila berikan output dalam format berikut (gunakan markdown bullet points):
                1. **Kekerapan Penggunaan:** (Ringkasan jumlah dan kepadatan)
                2. **Pola Waktu:** (Waktu mana paling sibuk? Pagi/Petang?)
                3. **Jenis Aktiviti Utama:** (Apakah fokus utama program? Mesyuarat/Bengkel/Lain-lain?)
                4. **Cadangan:** (Satu ayat cadangan pengurusan fasiliti)`
              }]
            }]
          })
        });
  
        const data = await response.json();
        const analysis = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (analysis) setAiAnalysisResult(analysis);
  
      } catch (error) {
        console.error("AI Analysis Error:", error);
        setAiAnalysisResult("Maaf, analisis tidak dapat dijana pada masa ini.");
      } finally {
        setIsAiAnalyzing(false);
      }
  };

  // --- PRINT FUNCTION ---
  const handlePrintMonthlyReport = () => {
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();
    const monthName = currentDate.toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' });
    
    // Filter bookings
    const monthlyBookings = bookings
        .filter(b => {
            if (b.location !== selectedLocation || b.room !== selectedRoom) return false;
            const bDate = new Date(b.date);
            return bDate.getMonth() === currentMonth && bDate.getFullYear() === currentYear;
        })
        .sort((a, b) => new Date(a.date) - new Date(b.date));

    if (monthlyBookings.length === 0) {
        alert("Tiada rekod untuk dicetak pada bulan ini.");
        return;
    }

    // Open print window
    // Note: In some iframe environments, popups might be blocked. 
    // We use a try-catch or checks, but standard window.open usually works if triggered by user click.
    const printWindow = window.open('', '_blank', 'width=900,height=600');
    if (!printWindow) {
        alert("Pop-up disekat. Sila benarkan pop-up untuk mencetak.");
        return;
    }

    const htmlContent = `
        <html>
        <head>
            <title>Laporan Penggunaan - ${monthName}</title>
            <style>
                body { font-family: sans-serif; padding: 20px; }
                h1 { text-align: center; font-size: 18px; text-transform: uppercase; margin-bottom: 5px; }
                h2 { text-align: center; font-size: 14px; margin-bottom: 20px; font-weight: normal; }
                .meta { margin-bottom: 20px; font-size: 12px; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
                table { width: 100%; border-collapse: collapse; font-size: 11px; }
                th, td { border: 1px solid #333; padding: 8px; text-align: left; }
                th { background-color: #f0f0f0; }
                .footer { margin-top: 30px; font-size: 10px; text-align: right; color: #666; }
                @media print {
                    @page { margin: 1cm; size: A4 portrait; }
                    button { display: none; }
                }
            </style>
        </head>
        <body>
            <h1>Rekod Penggunaan Fasiliti</h1>
            <h2>${selectedLocation}</h2>
            
            <div class="meta">
                <strong>Bilik:</strong> ${selectedRoom} <br/>
                <strong>Bulan:</strong> ${monthName} <br/>
                <strong>Jumlah Tempahan:</strong> ${monthlyBookings.length}
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width: 5%">Bil</th>
                        <th style="width: 15%">Tarikh</th>
                        <th style="width: 15%">Masa</th>
                        <th style="width: 25%">Program/Tujuan</th>
                        <th style="width: 25%">Pegawai</th>
                        <th style="width: 15%">Peserta</th>
                    </tr>
                </thead>
                <tbody>
                    ${monthlyBookings.map((b, index) => `
                        <tr>
                            <td>${index + 1}</td>
                            <td>${b.date}</td>
                            <td>${formatTimeDisplay(b.startTime)} - ${formatTimeDisplay(b.endTime)}</td>
                            <td>${b.purpose}</td>
                            <td>${b.officer}<br/><span style="font-size:9px;color:#666">${b.position}</span></td>
                            <td>${b.participants}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="footer">
                Dicetak pada: ${new Date().toLocaleString('ms-MY')} melalui SiFAS
            </div>
            
            <script>
                window.onload = function() { window.print(); }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  // --- 1. FETCH DATA PEGAWAI (CSV/API) ---
  useEffect(() => {
    let isMounted = true; 
    setIsLoadingOfficers(true);
    setApiError(false);

    const parseCSV = (csvText) => {
        const lines = csvText.split('\n');
        if (lines.length < 2) return [];

        const result = [];
        const header = lines[0].toUpperCase().split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(h => h.replace(/^"|"$/g, '').trim());
        
        let nameIdx = header.findIndex(h => h.includes('NAMA'));
        let posIdx = header.findIndex(h => h.includes('JAWATAN') || h.includes('PANGKAT'));
        let phoneIdx = header.findIndex(h => h.includes('FON') || h.includes('TEL'));

        if (nameIdx === -1) nameIdx = 1; 
        if (posIdx === -1) posIdx = 2;   
        if (phoneIdx === -1) phoneIdx = 4;

        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/^"|"$/g, '').trim());
            
            if (cols.length >= 2) {
                const name = cols[nameIdx] || "";
                const position = cols[posIdx] || "";
                const phone = cols[phoneIdx] || "-";

                if (name && !name.toUpperCase().includes('NAMA') && name.length > 2) {
                    result.push({
                        name: name.toUpperCase(),
                        position: position.toUpperCase(),
                        phone: phone
                    });
                }
            }
        }
        return result;
    };

    const fetchOfficers = async () => {
        try {
            const csvResponse = await fetch(GOOGLE_SHEET_CSV_URL);
            if (csvResponse.ok) {
                const text = await csvResponse.text();
                const data = parseCSV(text);
                if (isMounted && data.length > 0) {
                    setOfficerData(data);
                    setIsLoadingOfficers(false);
                    return;
                }
            }
            const apiResponse = await fetch(GOOGLE_SHEET_API_URL + "?action=read_officers", { redirect: "follow" });
            if (apiResponse.ok) {
                const data = await apiResponse.json();
                if (isMounted && Array.isArray(data)) {
                   setOfficerData(data);
                   return;
                }
            }
        } catch (e) {
            console.error("Gagal ambil data pegawai:", e);
        }
        if (isMounted) setIsLoadingOfficers(false);
    };

    fetchOfficers();
    return () => { isMounted = false };
  }, []);

  // --- 2. FETCH BOOKINGS (SYNC) ---
  const fetchBookings = async () => {
    setIsRefreshingBookings(true);
    try {
        const response = await fetch(GOOGLE_SHEET_API_URL + "?action=read_bookings", { redirect: "follow" });
        if (!response.ok) throw new Error("Gagal menyambung");
        
        const data = await response.json();
        
        if (Array.isArray(data)) {
            const activeBookings = data
                .filter(item => {
                    const rawStatus = item.status || item.STATUS || 'CONFIRMED';
                    const status = String(rawStatus).trim().toUpperCase();
                    const id = String(item.id || item.ID);
                    const isDeletedLocally = deletedIdsRef.current.has(id);
                    return status !== 'BATAL' && !isDeletedLocally;
                })
                .map(item => ({
                    id: item.id || item.ID || Date.now(), 
                    date: item.date || item.TARIKH || "", 
                    location: item.location || item.LOKASI || "",
                    room: item.room || item.BILIK || "",
                    officer: (item.officer || item.NAMA_PEGAWAI || "").toUpperCase(), 
                    position: item.position || item.JAWATAN || "",
                    purpose: item.purpose || item.TUJUAN || "",
                    startTime: formatTimeDisplay(item.startTime || item.MULA || ""),
                    endTime: formatTimeDisplay(item.endTime || item.TAMAT || ""),
                    participants: item.participants || item.PESERTA || "",
                    status: item.status || 'CONFIRMED'
                }));
            
            setBookings(activeBookings);
        }
    } catch (error) {
        console.warn("Gagal menyegerakkan tempahan:", error);
    } finally {
        setIsRefreshingBookings(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    const interval = setInterval(fetchBookings, 15000); 
    return () => clearInterval(interval);
  }, []);


  // --- HELPER FUNCTIONS ---
  const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const formatDate = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const getBookingsForDate = (dateStr) => {
    return bookings.filter(b => 
      b.date === dateStr && 
      b.location === selectedLocation && 
      b.room === selectedRoom
    ).sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  const getHolidayName = (dateStr) => PUBLIC_HOLIDAYS[dateStr] || null;

  const handleLocationChange = (e) => {
    const newLoc = e.target.value;
    setSelectedLocation(newLoc);
    setSelectedRoom(LOCATIONS[newLoc][0]);
  };

  const handleDateClick = (day) => {
    const dateStr = formatDate(currentDate.getFullYear(), currentDate.getMonth(), day);
    const dailyBookings = getBookingsForDate(dateStr);
    setSelectedDateStr(dateStr);
    setDeleteId(null); 
    if (dailyBookings.length > 0) {
      setShowListModal(true);
    } else {
      openBookingForm(dateStr);
    }
  };

  const openBookingForm = (dateStr) => {
    setSelectedDateStr(dateStr);
    setCurrentTimestamp(new Date().toLocaleString('en-MY', { hour12: true }));
    setShowListModal(false);
    setShowBookingModal(true);
    
    // Reset Mode Edit
    setIsEditing(false);
    setEditId(null);

    // Reset Form
    setFormError(''); 
    setFormName('');
    setFormPosition('');
    setFormPurpose('');
    setFormStartTime('');
    setFormEndTime('');
    setFormParticipants('');
    setFilteredOfficers([]);
  };

  const handleEditClick = (booking) => {
    setShowListModal(false);
    setShowBookingModal(true);
    
    setIsEditing(true);
    setEditId(booking.id);
    setSelectedDateStr(booking.date); 

    setFormName(booking.officer);
    setFormPosition(booking.position);
    setFormPurpose(booking.purpose);
    setFormStartTime(booking.startTime); 
    setFormEndTime(booking.endTime);
    setFormParticipants(booking.participants);
    setFormError('');
  };

  const initiateDelete = (id) => {
    setDeleteId(id);
  };

  const cancelDelete = () => {
    setDeleteId(null);
  };

  // --- DELETE BOOKING (SYNC FIX) ---
  const confirmDelete = async (bookingId) => {
    setIsDeleting(true);
    
    deletedIdsRef.current.add(String(bookingId));

    const originalBookings = [...bookings];
    const updatedBookings = bookings.filter(b => String(b.id) !== String(bookingId));
    setBookings(updatedBookings); 
    setDeleteId(null);

    try {
        await fetch(GOOGLE_SHEET_API_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: 'cancel', 
                id: bookingId
            })
        });
        
        const remaining = updatedBookings.filter(b => b.date === selectedDateStr && b.location === selectedLocation && b.room === selectedRoom);
        if (remaining.length === 0) setShowListModal(false);
        
        alert("Tempahan berjaya dipadam dari sistem.");
        // Short delay before fetching to allow script time to process
        setTimeout(() => fetchBookings(), 1000);

    } catch (error) {
        console.error("Gagal membatalkan di server:", error);
        alert("Gagal membatalkan dari server (Ralat Rangkaian).");
        // Revert UI on fatal error (though with no-cors we might not know)
        setBookings(originalBookings);
    } finally {
        setIsDeleting(false);
    }
  };

  const isTimeOverlapping = (newStart, newEnd) => {
    // Jika sedang edit, kecualikan tempahan semasa dari check overlap
    const dailyBookings = getBookingsForDate(selectedDateStr).filter(b => isEditing ? String(b.id) !== String(editId) : true);
    
    const toMinutes = (timeStr) => {
      const cleanTime = formatTimeDisplay(timeStr).substring(0, 5);
      const [h, m] = cleanTime.split(':').map(Number);
      return h * 60 + m;
    };
    
    const [sH, sM] = newStart.split(':').map(Number);
    const startMins = sH * 60 + sM;
    const [eH, eM] = newEnd.split(':').map(Number);
    const endMins = eH * 60 + eM;

    return dailyBookings.some(booking => {
       // Check Overlap
       const bStart = toMinutes(booking.startTime);
       const bEnd = toMinutes(booking.endTime);
       return (startMins < bEnd && endMins > bStart);
    });
  };

  // --- FORM HANDLERS ---
  const handleNameChange = (e) => {
    const userInput = e.target.value.toUpperCase();
    setFormName(userInput);
    if (userInput.length > 0 && officerData.length > 0) {
      const matches = officerData.filter(officer => officer.name && officer.name.includes(userInput));
      setFilteredOfficers(matches);
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectOfficer = (officer) => {
    setFormName(officer.name);
    setFormPosition(officer.position); 
    setShowSuggestions(false);
  };

  const getFilteredDirectory = () => {
    if (!directorySearch) return officerData;
    const search = directorySearch.toUpperCase();
    return officerData.filter(o => (o.name && o.name.includes(search)) || (o.position && o.position.includes(search)));
  };

  const handleParticipantsChange = (e) => {
    const value = e.target.value;
    if (value === '' || /^[0-9\b]+$/.test(value)) {
      setFormParticipants(value);
      if (formError.includes("peserta")) setFormError("");
    } else {
       setFormError("RALAT: Sila masukkan nombor sahaja.");
    }
  };

  // --- SUBMIT BOOKING (CREATE & EDIT) ---
  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    setFormError('');
    
    if (isNaN(Number(formParticipants)) || formParticipants === '' || Number(formParticipants) <= 0) {
        setFormError("RALAT: Bilangan peserta tidak sah.");
        return;
    }
    if (formStartTime >= formEndTime) {
        setFormError("RALAT: Masa tamat mesti selepas masa mula.");
        return;
    }
    if (isTimeOverlapping(formStartTime, formEndTime)) {
        setFormError("RALAT: Masa bertindih dengan tempahan lain.");
        return;
    }
    
    setIsSubmitting(true);
    
    const currentId = isEditing ? String(editId) : String(Date.now()); 

    const timestampForSheet = new Date().toLocaleString('en-GB', {
       year: 'numeric', month: '2-digit', day: '2-digit',
       hour: '2-digit', minute: '2-digit', second: '2-digit',
       hour12: false, 
       timeZone: 'Asia/Kuala_Lumpur'
    });

    const bookingPayload = {
      id: currentId,
      date: selectedDateStr,
      location: selectedLocation,
      room: selectedRoom,
      officer: formName.toUpperCase(), 
      position: formPosition, 
      department: formPosition, 
      purpose: formPurpose, 
      startTime: formStartTime, 
      endTime: formEndTime,     
      participants: formParticipants,
      timestamp: timestampForSheet, 
      action: isEditing ? 'edit' : 'create', // Flag action penting untuk Apps Script
      status: 'CONFIRMED' 
    };

    if (isEditing) {
        const updatedList = bookings.map(b => String(b.id) === currentId ? { ...b, ...bookingPayload } : b);
        setBookings(updatedList);
    } else {
        const updatedList = [...bookings, bookingPayload];
        setBookings(updatedList);
    }

    try {
        await fetch(GOOGLE_SHEET_API_URL, {
            method: 'POST',
            mode: 'no-cors', 
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bookingPayload)
        });
        
        alert(isEditing ? "Tempahan berjaya dikemaskini!" : "Tempahan berjaya direkodkan!");
        setTimeout(() => {
           fetchBookings();
        }, 1000);
        
    } catch (error) {
        console.error("Ralat simpan:", error);
        alert("Amaran: Gagal simpan ke server.");
    } finally {
        setIsSubmitting(false);
        setIsEditing(false); // Reset mode
        setFormName('');
        setFormPosition('');
        setFormPurpose('');
        setFormStartTime('');
        setFormEndTime('');
        setFormParticipants('');
        setFormError('');
        setShowBookingModal(false);
    }
  };

  const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

  // --- RENDER ---
  const renderCalendarDays = () => {
    const daysInMonth = getDaysInMonth(currentDate);
    const firstDay = getFirstDayOfMonth(currentDate);
    const days = [];
    
    const today = new Date();
    const isCurrentMonth = today.getMonth() === currentDate.getMonth() && today.getFullYear() === currentDate.getFullYear();
    const currentDay = today.getDate();

    // Responsive Fix: Use block for empty cells to maintain grid alignment on mobile
    // Height adjusted for mobile to reduce scrolling
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} className="min-h-[6rem] md:min-h-[8rem] bg-slate-50/20 block border-r border-b border-slate-100/50"></div>);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = formatDate(currentDate.getFullYear(), currentDate.getMonth(), day);
      const dailyBookings = getBookingsForDate(dateStr);
      const isBooked = dailyBookings.length > 0;
      const holidayName = getHolidayName(dateStr);
      const dayOfWeek = new Date(currentDate.getFullYear(), currentDate.getMonth(), day).getDay();
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6; 
      const isToday = isCurrentMonth && day === currentDay;
      
      let bgClass = 'bg-white';
      let borderClass = 'border-slate-100';
      
      if (isBooked) {
          bgClass = 'bg-gradient-to-br from-white via-rose-50 to-rose-100'; 
          borderClass = 'border-rose-100';
      } else if (holidayName || isWeekend) {
          bgClass = 'bg-gradient-to-br from-white via-amber-50 to-amber-100'; 
          borderClass = 'border-amber-100';
      }

      // Responsive Fix: 
      // 1. Reduced min-height on mobile (6rem vs 9rem)
      // 2. Reduced padding on mobile (p-1.5 vs p-3)
      days.push(
        <div key={day} onClick={() => handleDateClick(day)} className={`min-h-[6rem] md:min-h-[9rem] p-1.5 md:p-3 transition-all duration-300 relative group cursor-pointer flex flex-col ${bgClass} border-r border-b ${borderClass} hover:shadow-2xl hover:shadow-slate-200 hover:z-20 hover:-translate-y-1 hover:border-blue-200`}>
          <div className="flex justify-between items-start mb-2">
            <span className={`text-sm font-bold w-6 h-6 md:w-8 md:h-8 flex items-center justify-center rounded-full transition-all duration-300 shadow-sm ${isToday ? 'bg-slate-800 text-white scale-110 shadow-lg' : isBooked ? 'bg-white/80 text-rose-600 ring-1 ring-rose-200' : (holidayName || isWeekend) ? 'bg-white/80 text-amber-600 ring-1 ring-amber-200' : 'bg-slate-50 text-slate-500 group-hover:bg-blue-600 group-hover:text-white'}`}>{day}</span>
            <div className="flex gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
              {holidayName && <CalendarDays size={16} className="text-amber-700 drop-shadow-sm md:w-[18px] md:h-[18px]" />}
              {isBooked && <User size={16} className="text-rose-600 drop-shadow-sm md:w-[18px] md:h-[18px]" />}
            </div>
          </div>
          {holidayName && (<div className="mb-2 bg-white/60 backdrop-blur-sm text-amber-800 text-[9px] md:text-[10px] px-1.5 md:px-2 py-1 rounded border border-amber-200/50 font-bold uppercase leading-tight truncate tracking-wide shadow-sm">{holidayName}</div>)}
          <div className="flex-1 flex flex-col gap-1 overflow-hidden mt-1">
            {isBooked ? (
              dailyBookings.map((booking) => (
                <div key={booking.id} className="bg-white/90 backdrop-blur-sm border-l-[3px] border-rose-400 pl-1.5 md:pl-2 py-1 md:py-1.5 pr-2 rounded-r-md text-[9px] md:text-[10px] shadow-sm hover:shadow-md transition-all group-hover:bg-white border border-rose-100/50">
                  <div className="flex items-center gap-1 text-slate-400 font-mono text-[8px] md:text-[9px] mb-0.5"><Clock size={8} /> {formatTimeDisplay(booking.startTime)} - {formatTimeDisplay(booking.endTime)}</div>
                  <div className="font-bold text-slate-700 truncate leading-tight uppercase">{booking.officer}</div>
                </div>
              ))
            ) : (
              <div className="mt-auto mb-1 text-emerald-600 font-medium opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-2 group-hover:translate-y-0 flex items-center justify-end gap-1.5 text-[9px] md:text-[11px] bg-emerald-50/80 backdrop-blur-sm py-1 px-2 rounded-full self-end border border-emerald-100"><CheckCircle size={10} className="md:w-3 md:h-3" />{(holidayName || isWeekend) ? 'Boleh' : 'Kosong'}</div>
            )}
          </div>
        </div>
      );
    }
    return days;
  };

  // --- LIST MODAL ---
  const ListModal = () => {
    const dailyBookings = getBookingsForDate(selectedDateStr);
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300 flex items-center justify-center p-4">
        {/* Responsive Fix: Added w-full max-w-lg m-auto to ensure it centers well on mobile */}
        <div className="relative transform overflow-hidden rounded-2xl bg-white text-left shadow-2xl transition-all w-full max-w-lg border border-slate-100 m-auto flex flex-col max-h-[90vh]">
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-5 border-b border-slate-100 flex justify-between items-center text-white shrink-0">
              <div><h3 className="font-bold text-slate-800 text-xl tracking-tight text-white">Tempahan : {selectedDateStr}</h3><p className="text-xs font-medium text-slate-400 uppercase tracking-wide mt-1">{selectedLocation} • {selectedRoom}</p></div>
              <button onClick={() => setShowListModal(false)} className="text-slate-400 hover:text-white hover:bg-slate-100/10 p-2 rounded-full transition-colors"><XCircle /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 bg-slate-50/30 flex-1">
              {dailyBookings.length === 0 ? (<div className="flex flex-col items-center justify-center py-10 text-slate-400"><CalendarDays size={48} className="mb-2 opacity-20" /><p className="italic">Tiada tempahan pada tarikh ini.</p></div>) : (
                dailyBookings.map((b) => (
                  <div key={b.id} className={`border rounded-xl p-4 transition-all bg-white shadow-sm ${deleteId === b.id ? 'border-rose-500 ring-2 ring-rose-100' : 'border-slate-200 hover:shadow-lg hover:-translate-y-0.5'}`}>
                    {deleteId === b.id ? (
                      <div className="flex flex-col items-center justify-center py-2 space-y-3"><div className="flex items-center text-rose-600 font-bold gap-2"><AlertTriangle size={20} /><span>Batalkan Tempahan Ini?</span></div><p className="text-xs text-slate-500 text-center">Tindakan ini akan mengemaskini status kepada 'BATAL'.</p><div className="flex gap-2"><button onClick={cancelDelete} className="px-4 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-sm hover:bg-slate-200 font-medium transition-colors">Batal</button><button onClick={() => confirmDelete(b.id)} disabled={isDeleting} className="px-4 py-1.5 bg-rose-600 text-white rounded-lg text-sm hover:bg-rose-700 font-bold shadow-lg shadow-rose-200 transition-colors">{isDeleting ? 'Memproses...' : 'Ya, Batalkan'}</button></div></div>
                    ) : (
                      <><div className="flex justify-between items-start"><div><div className="flex items-center gap-2 mb-1"><span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">{formatTimeDisplay(b.startTime)} - {formatTimeDisplay(b.endTime)}</span></div><h4 className="font-bold text-slate-800 uppercase tracking-tight">{b.officer}</h4><p className="text-xs text-slate-500 uppercase font-medium">{b.position}</p></div>
                      <div className="flex gap-2 items-start">
                          <button onClick={() => handleEditClick(b)} className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-all" title="Kemaskini Tempahan"><Edit size={18} /></button>
                          <button onClick={() => initiateDelete(b.id)} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-full transition-all" title="Batalkan Tempahan"><Trash2 size={18} /></button>
                      </div>
                      </div><div className="mt-3 text-sm text-slate-600 border-t border-slate-50 pt-2"><span className="font-bold text-[10px] text-slate-400 uppercase tracking-wider block mb-0.5">PROGRAM</span><span className="uppercase font-medium">{b.purpose}</span></div><div className="mt-2 text-xs text-slate-500 flex items-center gap-1"><Users size={12} /> Peserta: <span className="font-semibold">{b.participants} orang</span></div></>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="p-5 bg-white border-t border-slate-100 flex justify-end shrink-0"><button onClick={() => openBookingForm(selectedDateStr)} className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-5 py-2.5 rounded-xl hover:shadow-lg hover:shadow-blue-200 transition-all active:scale-95 font-medium"><PlusCircle size={18} /> Tambah Tempahan</button></div>
        </div>
      </div>
    );
  };

  // --- ANALYSIS MODAL ---
  const AnalysisModal = () => (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 flex flex-col max-h-[80vh]">
            <div className="bg-gradient-to-r from-violet-900 to-violet-800 p-5 border-b border-violet-700 flex justify-between items-center text-white">
                <div>
                    <h3 className="font-bold text-xl tracking-tight flex items-center gap-2"><Sparkles size={20} className="text-yellow-300" /> Analisis Bulanan AI</h3>
                    <p className="text-xs font-medium text-violet-200 uppercase tracking-wide mt-1">{currentDate.toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' })} • {selectedRoom}</p>
                </div>
                <button onClick={() => setShowAnalysisModal(false)} className="text-violet-200 hover:text-white hover:bg-white/10 p-2 rounded-full transition-colors"><XCircle /></button>
            </div>
            <div className="p-6 overflow-y-auto">
                {isAiAnalyzing ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-3">
                        <Loader2 size={40} className="animate-spin text-violet-600" />
                        <p className="text-sm text-slate-500 font-medium animate-pulse">Sedang menganalisis data tempahan...</p>
                    </div>
                ) : (
                    <div className="prose prose-sm prose-violet max-w-none text-slate-700 leading-relaxed whitespace-pre-line">
                        {aiAnalysisResult}
                    </div>
                )}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-200 text-center">
                <p className="text-[10px] text-slate-400 italic">Analisis dijana oleh Gemini AI. Sila semak untuk ketepatan.</p>
            </div>
        </div>
    </div>
  );

  // --- DIRECTORY MODAL ---
  const DirectoryModal = () => {
    const officers = getFilteredDirectory();
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-0">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[80vh]">
            <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-5 border-b border-slate-100 flex justify-between items-center text-white">
              <div><h3 className="font-bold text-xl tracking-tight flex items-center gap-2"><Book size={24} className="text-blue-300" /> Direktori Organisasi</h3><p className="text-xs font-medium text-slate-400 uppercase tracking-wide mt-1">PPD Kulim Bandar Baharu</p></div>
              <button onClick={() => setShowDirectoryModal(false)} className="text-slate-300 hover:text-white hover:bg-white/10 p-2 rounded-full transition-colors"><XCircle /></button>
            </div>
            <div className="p-4 bg-slate-50 border-b border-slate-200"><div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={20} /><input type="text" className="w-full pl-10 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-700 shadow-sm" placeholder="Cari Nama Pegawai atau Jawatan..." value={directorySearch} onChange={(e) => setDirectorySearch(e.target.value)} autoFocus /></div></div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-white">
              {isLoadingOfficers ? (<div className="flex flex-col items-center justify-center py-10 text-slate-400 gap-2"><Loader2 size={30} className="animate-spin text-blue-500" /><p>Memuat turun data pegawai...</p></div>) : officers.length === 0 ? (<div className="text-center py-10 text-slate-400"><p>Tiada pegawai dijumpai.</p></div>) : (
                officers.map((officer, index) => (
                  <div key={index} className="flex items-center justify-between p-4 border border-slate-100 rounded-xl hover:bg-slate-50 hover:border-blue-200 transition-all group"><div><h4 className="font-bold text-slate-800 text-sm uppercase">{officer.name}</h4><div className="flex items-center gap-1 mt-1"><Briefcase size={12} className="text-slate-400" /><p className="text-xs text-slate-500 font-medium uppercase">{officer.position || "TIADA JAWATAN"}</p></div></div><div className="flex items-center gap-2 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100 group-hover:bg-blue-100 transition-colors"><Phone size={14} className="text-blue-600" /><span className="text-sm font-bold text-blue-800">{officer.phone}</span></div></div>
                ))
              )}
            </div>
            <div className="p-3 bg-slate-50 text-center text-xs text-slate-400 border-t border-slate-200 flex justify-between items-center px-6"><span>{officers.length} Pegawai disenaraikan</span></div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      {/* HEADER */}
      <header className="bg-gradient-to-r from-slate-900 via-blue-900 to-slate-900 text-white shadow-xl sticky top-0 z-30 border-b border-white/10 pb-4">
        <div className="max-w-7xl mx-auto px-4 pt-4 flex flex-col items-center">
          
          {/* LOGO PPD (Atas Tengah) */}
          <div className="mb-4 relative z-10 group">
              <div className="absolute inset-0 bg-blue-500/30 blur-xl rounded-full opacity-50 group-hover:opacity-75 transition duration-500"></div>
              <img src="https://drive.google.com/thumbnail?id=1_TVr0kmm7Dtl_o3ok2Pp3YdX29ndDk2I&sz=w500" alt="Logo PPD KBB" className="h-28 md:h-32 w-auto object-contain drop-shadow-[0_0_20px_rgba(255,255,255,0.6)] filter brightness-110 contrast-125 saturate-110 relative z-10 hover:scale-105 transition-transform duration-300" referrerPolicy="no-referrer" onError={() => setLogoError(true)} />
          </div>

          {/* PEMISAH (Mirror Effect) */}
          <div className="w-full h-px bg-gradient-to-r from-transparent via-white/30 to-transparent shadow-[0_1px_3px_rgba(255,255,255,0.2)] mb-4"></div>

          {/* BARIS BAWAH: SiFAS Logo + Title & Date */}
          <div className="w-full flex flex-col md:flex-row justify-between items-center gap-4">
              {/* KIRI: Logo SiFAS + Teks */}
              <div className="flex items-center gap-4">
                 <img src="https://drive.google.com/thumbnail?id=1-QD3VE9M41hcda_7672A0cSsHhkDstrc&sz=w200" alt="Logo SiFAS" className="h-16 w-auto object-contain drop-shadow-md bg-white/10 rounded-lg p-1 backdrop-blur-sm border border-white/20" referrerPolicy="no-referrer" />
                 <div className="text-center md:text-left">
                    <h1 className="text-xs md:text-sm font-extrabold tracking-tight text-white uppercase drop-shadow-md leading-tight">SISTEM TEMPAHAN FASILITI BERSEPADU</h1>
                    <p className="text-[10px] md:text-xs font-serif italic text-blue-200 tracking-wider mt-0.5">"Pengurusan Fasiliti Berkualiti"</p>
                 </div>
              </div>

              {/* KANAN: Selamat Datang & Tarikh */}
              <div className="bg-white/10 px-5 py-2 rounded-full border border-white/10 backdrop-blur-md shadow-inner flex items-center gap-3">
                 <CalendarDays size={16} className="text-blue-300" />
                 <div>
                    <p className="text-[10px] text-blue-200 uppercase tracking-wider font-bold leading-none">Selamat Datang</p>
                    <p className="text-xs font-bold text-white leading-tight">{new Date().toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                 </div>
              </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-7xl mx-auto px-4 py-8 flex-grow w-full">
        {/* PANEL KAWALAN */}
        <div className="bg-white rounded-2xl shadow-lg shadow-slate-200/50 p-6 mb-8 border border-slate-100 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-gradient-to-b from-blue-500 to-blue-700"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative z-10">
            <div className="space-y-4">
              <div className="space-y-2"><label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2"><MapPin size={14} /> LOKASI</label><div className="relative"><select value={selectedLocation} onChange={(e) => { setSelectedLocation(e.target.value); setSelectedRoom(LOCATIONS[e.target.value][0]); }} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all appearance-none font-medium text-slate-700">{Object.keys(LOCATIONS).map(loc => (<option key={loc} value={loc}>{loc}</option>))}</select><div className="absolute right-3 top-3.5 pointer-events-none text-slate-400"><ChevronRight size={16} className="rotate-90" /></div></div></div>
              <button onClick={() => setShowDirectoryModal(true)} className="w-full flex items-center justify-start gap-3 pl-4 bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl text-sm font-bold transition-all border border-slate-200 hover:shadow-md hover:border-slate-300" title="Cari No Telefon Pegawai"><Book size={16} className="text-blue-600" /><span>DIREKTORI ORGANISASI</span></button>
            </div>
            <div className="space-y-4">
                <div className="space-y-2"><label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2"><Monitor size={14} /> Fasiliti / Bilik</label><div className="relative"><select value={selectedRoom} onChange={(e) => setSelectedRoom(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all appearance-none font-medium text-slate-700">{LOCATIONS[selectedLocation].map(room => (<option key={room} value={room}>{room}</option>))}</select><div className="absolute right-3 top-3.5 pointer-events-none text-slate-400"><ChevronRight size={16} className="rotate-90" /></div></div></div>
                <div className="flex gap-2">
                    <button onClick={handleMonthlyAnalysis} className="flex-1 flex items-center justify-center gap-2 bg-violet-100 hover:bg-violet-200 text-violet-800 px-3 py-2 rounded-xl text-xs font-bold transition-all border border-violet-200 shadow-sm" title="Analisis Bulanan AI"><Sparkles size={14} /> Analisis AI</button>
                    <button onClick={handlePrintMonthlyReport} className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-xs font-bold transition-all border border-slate-200 shadow-sm" title="Cetak Rekod"><Printer size={14} /> Cetak Laporan</button>
                </div>
            </div>
            <div className="flex flex-col justify-center space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
               <div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-3 h-3 bg-white border border-slate-300 rounded-full shadow-sm"></div><span className="text-xs font-medium text-slate-600">Putih: <b>Kosong</b></span></div>{isRefreshingBookings && <Loader2 size={14} className="animate-spin text-slate-500" />}</div>
               <div className="flex items-center gap-3"><div className="w-3 h-3 bg-gradient-to-br from-white to-rose-100 border border-rose-200 rounded-full shadow-sm"></div><span className="text-xs font-medium text-slate-600">Rose: <b>Ada Tempahan</b></span></div>
               <div className="flex items-center gap-3"><div className="w-3 h-3 bg-gradient-to-br from-white to-amber-100 border border-amber-200 rounded-full shadow-sm"></div><span className="text-xs font-medium text-slate-600">Amber: <b>Cuti</b></span></div>
            </div>
          </div>
        </div>

        {/* KALENDAR */}
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 overflow-hidden border border-slate-100">
          <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-5 flex justify-between items-center text-white relative overflow-hidden shadow-md">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-500 to-transparent pointer-events-none"></div>
            <button onClick={prevMonth} className="p-2 hover:bg-white/10 rounded-full transition-colors relative z-10"><ChevronLeft /></button>
            <h2 className="text-xl md:text-2xl font-bold uppercase tracking-widest text-center relative z-10">{currentDate.toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' })}</h2>
            <button onClick={nextMonth} className="p-2 hover:bg-white/10 rounded-full transition-colors relative z-10"><ChevronRight /></button>
          </div>
          <div className="grid grid-cols-7 bg-slate-50/50 border-b border-slate-100">{['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'].map(day => (<div key={day} className={`py-2 md:py-4 text-center text-[10px] md:text-xs font-bold uppercase tracking-widest ${['Jumaat', 'Sabtu'].includes(day) ? 'text-amber-700/70' : 'text-slate-400'}`}>{day}</div>))}</div>
          <div className="grid grid-cols-7 border-l border-slate-100">{renderCalendarDays()}</div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 mt-auto py-6">
        <div className="max-w-7xl mx-auto px-4 flex flex-col items-center gap-3">
          <div className="text-center mb-1"><p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase mb-1">Hak Cipta Terpelihara</p><p className="text-xs text-slate-700 font-bold uppercase tracking-tight">Unit Sumber dan Teknologi Pendidikan</p><p className="text-xs text-slate-700 font-bold uppercase tracking-tight">Pejabat Pendidikan Daerah Kulim Bandar Baharu</p></div>
          <div className="flex flex-row items-center gap-3 justify-center"><img src="https://drive.google.com/thumbnail?id=1Sn3vbUtNDaLqJQpHsLX263nIRlu7JeCp&sz=w200" alt="Logo Kiri" className="h-16 w-auto object-contain" referrerPolicy="no-referrer" /><img src="https://drive.google.com/thumbnail?id=1cILS74sCbkiUCpwJmcelGJefbF_sHyq5&sz=w200" alt="Logo Kanan" className="h-8 w-auto object-contain" referrerPolicy="no-referrer" /></div>
        </div>
      </footer>

      {/* MODALS */}
      {showListModal && <ListModal />}
      {showDirectoryModal && <DirectoryModal />}
      {showAnalysisModal && <AnalysisModal />}

      {/* BOOKING MODAL */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-5 flex justify-between items-center text-white rounded-t-2xl shadow-lg relative overflow-hidden shrink-0">
               <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-16 translate-x-16 blur-2xl"></div>
              <h3 className="font-bold text-lg flex items-center gap-2 relative z-10 tracking-wide"><CheckCircle size={22} className="text-blue-200" /> {isEditing ? "Kemaskini Tempahan" : "Borang Tempahan"}</h3>
              <button onClick={() => setShowBookingModal(false)} className="hover:text-blue-200 hover:bg-white/10 p-1 rounded-full transition-all relative z-10"><XCircle /></button>
            </div>
            
            <form onSubmit={handleSubmitBooking} className="p-6 space-y-5 overflow-y-auto">
              
              {/* INFO LOKASI & BILIK SAHAJA (TARIKH DIBUANG DARI PAPARAN BORANG) */}
              <div className="bg-slate-100 p-5 rounded-xl border border-slate-200 text-sm space-y-2 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-slate-400/50"></div>
                  <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs tracking-wider">Lokasi</span><span className="text-slate-800 font-bold text-right pl-4">{selectedLocation}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs tracking-wider">Bilik</span><span className="text-slate-800 font-bold text-right pl-4">{selectedRoom}</span></div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="md:col-span-2 relative"><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Nama Pegawai Pemohon</label><div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={18} /><input required type="text" className="w-full pl-10 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase transition-all font-medium text-slate-700 placeholder-slate-300" placeholder="CARI NAMA ATAU TAIP MANUAL" value={formName} onChange={handleNameChange} onFocus={() => { if(formName) setShowSuggestions(true) }} /></div>
                  {showSuggestions && filteredOfficers.length > 0 && (<div className="absolute z-50 w-full bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto mt-1 animate-in fade-in slide-in-from-top-2">{filteredOfficers.map((officer, index) => (<div key={index} onClick={() => selectOfficer(officer)} className="p-3 hover:bg-blue-50 cursor-pointer border-b border-slate-50 last:border-0"><p className="text-xs font-bold text-slate-700 uppercase">{officer.name}</p><p className="text-[10px] text-slate-500 uppercase">{officer.position}</p></div>))}</div>)}
                </div>
                <div className="md:col-span-2"><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Jawatan</label><div className="relative"><Briefcase className="absolute left-3 top-3 text-slate-400" size={18} /><input required type="text" className="w-full pl-10 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase bg-white transition-all font-medium text-slate-700" placeholder="JAWATAN (AUTO-FILL)" value={formPosition} onChange={e => setFormPosition(e.target.value.toUpperCase())} /></div></div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Tujuan / Nama Program</label>
                  {/* AI BUTTON HERE */}
                  <button 
                    type="button" 
                    onClick={handleAiFormalize} 
                    disabled={isAiGenerating}
                    className="flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-700 px-2 py-1 rounded-full border border-indigo-100 hover:bg-indigo-100 transition-colors font-semibold shadow-sm"
                  >
                    {isAiGenerating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {isAiGenerating ? 'Memurnikan...' : 'Bantuan AI (Ayat Rasmi)'}
                  </button>
                </div>
                <textarea required className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase transition-all font-medium text-slate-700 placeholder-slate-300" placeholder="SILA NYATAKAN NAMA PROGRAM" rows={3} value={formPurpose} onChange={e => setFormPurpose(e.target.value.toUpperCase())}></textarea>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Mula</label><div className="relative"><Clock className="absolute left-3 top-3 text-slate-400" size={18} /><input required type="time" className="w-full pl-10 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-700" value={formStartTime} onChange={e => setFormStartTime(e.target.value)} /></div></div>
                <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tamat</label><div className="relative"><Clock className="absolute left-3 top-3 text-slate-400" size={18} /><input required type="time" className="w-full pl-10 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-700" value={formEndTime} onChange={e => setFormEndTime(e.target.value)} /></div></div>
              </div>

              <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Anggaran Bilangan Peserta</label><div className="relative"><Users className="absolute left-3 top-3 text-slate-400" size={18} /><input required type="text" className="w-full pl-10 p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-700 placeholder-slate-300" placeholder="Jumlah peserta (angka sahaja)" value={formParticipants} onChange={handleParticipantsChange} /></div></div>

              {/* FOOTER - Updated with Error Message inside sticky footer */}
              <div className="pt-4 border-t border-slate-100 mt-2 bg-slate-50 -mx-6 -mb-6 p-6 rounded-b-2xl sticky bottom-0 z-10 flex flex-col gap-3">
                  {formError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded-r-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 shadow-sm">
                        <AlertCircle className="text-red-600 shrink-0" size={20} />
                        <p className="text-sm text-red-700 font-bold leading-tight">{formError}</p>
                    </div>
                  )}
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setShowBookingModal(false)} className="px-5 py-2.5 text-slate-600 hover:bg-slate-200 rounded-xl font-medium transition-colors">Batal</button>
                    <button type="submit" disabled={isSubmitting} className={`px-6 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:shadow-lg hover:shadow-blue-200 transition-all transform active:scale-95 font-bold tracking-wide flex items-center gap-2 ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}>{isSubmitting ? (<><Loader2 size={18} className="animate-spin" /> Menghantar...</>) : (<><Save size={18} /> {isEditing ? "Simpan Perubahan" : "Hantar Tempahan"}</>)}</button>
                  </div>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}