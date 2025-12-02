// server.js - EŞLEŞME OYUNU İÇİN GÜNCELLENMİŞ KOD

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// --- Oyun Durumu Değişkenleri ---
let players = []; 
let gameRoom = 'mainRoom'; 
let currentGuesses = {}; 
let playersGuessed = 0; 
let roundNumber = 0; // Tur sayısını takip edelim

// Statik dosyalar için Express'i yapılandır (index.html'i sunmak için)
app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/index.html');
});

function startNewRound() {
    roundNumber++;
    currentGuesses = {};
    playersGuessed = 0; 
    console.log(`--- Yeni Tur Başladı: ${roundNumber} ---`);
    
    io.to(gameRoom).emit('newRound', { 
        message: `Tur ${roundNumber} başladı! Rakibinizin ne tahmin edeceğini yazın.`
    });
}

io.on('connection', (socket) => {
    console.log('Bir kullanıcı bağlandı:', socket.id);

    players.push(socket.id);
    socket.join(gameRoom);
    
    // Oyuncuların kim olduğunu bilmek için ID'lerini gönderelim
    io.to(gameRoom).emit('playerList', players);
    io.to(gameRoom).emit('playerCountUpdate', { count: players.length });

    if (players.length === 2 && roundNumber === 0) {
        startNewRound();
    }
    
    // ------------------------------------
    // İstemciden gelen tahminleri dinle
    // ------------------------------------
    socket.on('makeGuess', (data) => {
        if (currentGuesses.hasOwnProperty(socket.id)) {
            socket.emit('error', 'Bu turda zaten tahmin yaptınız!');
            return;
        }

        const guess = parseInt(data.guess);
        if (isNaN(guess)) { // Sayı kısıtlamasını kaldırıp sadece sayı olup olmadığını kontrol ediyoruz
            socket.emit('error', 'Lütfen geçerli bir sayı girin.');
            return;
        }

        // Tahmini sunucuda gizli olarak kaydet
        currentGuesses[socket.id] = guess;
        playersGuessed++;
        console.log(`Oyuncu ${socket.id} tahmini kaydedildi: ${guess}`);
        
        // Tahmin yapan oyuncuya kendi tahmininin alındığını bildir
        socket.emit('guessReceived', { guess: guess });

        // İki oyuncu da tahminini yaptı mı kontrol et
        if (playersGuessed === 2) {
            const playerIDs = Object.keys(currentGuesses);
            checkResults(playerIDs);
        }
    });

    // ------------------------------------
    // Bağlantı kesildiğinde
    // ------------------------------------
    socket.on('disconnect', () => {
        console.log('Bir kullanıcı ayrıldı:', socket.id);
        players = players.filter(id => id !== socket.id);
        delete currentGuesses[socket.id];
        
        io.to(gameRoom).emit('playerList', players);
        io.to(gameRoom).emit('playerCountUpdate', { count: players.length });
        
        if (players.length < 2) {
            roundNumber = 0; 
            io.to(gameRoom).emit('resetGame', 'Yeterli oyuncu yok. Yeni oyuncu bekleniyor...');
        }
    });
});

// Oyun sonuçlarını hesapla ve yayınla
function checkResults(playerIDs) {
    // Her iki oyuncunun ID'sini de biliyoruz (playerIDs[0] ve playerIDs[1])
    const player1ID = playerIDs[0];
    const player2ID = playerIDs[1];
    
    const guess1 = currentGuesses[player1ID];
    const guess2 = currentGuesses[player2ID];

    let message;
    
    // TAHMİN EŞLEŞMESİ KURALI
    if (guess1 === guess2) {
        message = "🎉 TEBRİKLER, EŞDEĞER TAHMİNLERDE BULUNDUNUZ!";
    } else {
        message = "❌ YANLIŞ TAHMİN.";
    }

    // Herkese sonuçları gönder
    io.to(gameRoom).emit('gameOver', {
        message: message,
        guesses: currentGuesses,
        playerIDs: playerIDs
    });

    // 5 saniye sonra yeni tur başlat
    setTimeout(startNewRound, 5000);
}


const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Sunucu http://localhost:${PORT} adresinde çalışıyor`);
});