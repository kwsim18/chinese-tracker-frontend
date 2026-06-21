'use client';
import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Volume2, Award, History, RotateCcw, Hash, ImageIcon, Loader2, Sparkles, BookOpen, AlertCircle, CheckCircle } from 'lucide-react';
import { createWorker } from 'tesseract.js';

export default function Home() {
  const [essay, setEssay] = useState("老师好，今天我给大家背诵一首诗。");
  const [isRecording, setIsRecording] = useState(false);
  const [evaluatedWords, setEvaluatedWords] = useState([]);
  const [scores, setScores] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Gamification & Feature States
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState(null);
  const [practiceHistory, setPracticeHistory] = useState([]);
  const [wordCount, setWordCount] = useState(0);
  const [speechSpeed, setSpeechSpeed] = useState(0.75); 
  const [unlockedBadges, setUnlockedBadges] = useState([]);
  
  // Feature Upgrade: Mistake Box State
  const [mistakeBox, setMistakeBox] = useState([]);
  
  const audioContextRef = useRef(null);
  const processorRef = useRef(null);
  const streamRef = useRef(null);
  const audioBuffersRef = useRef([]);
  const fileInputRef = useRef(null);

  const cleanTextRegex = /[\u3000-\u303F\uFF00-\uFFEF\s.,\/#!$%\^&\*;:{}=\-_`~()？。，！“”‘’\n\r]/g;

  useEffect(() => {
    const cleanText = essay.replace(cleanTextRegex, "");
    setWordCount(cleanText.length);
  }, [essay]);

  // Load history, badges, and mistake box on mount
  useEffect(() => {
    const savedHistory = localStorage.getItem('sjkc_practice_history');
    if (savedHistory) {
      try {
        const parsedHistory = JSON.parse(savedHistory);
        setPracticeHistory(parsedHistory);
        evaluateTrophyCase(parsedHistory);
      } catch (e) { console.error(e); }
    }

    const savedMistakes = localStorage.getItem('sjkc_mistake_box');
    if (savedMistakes) {
      try { setMistakeBox(JSON.parse(savedMistakes)); } catch (e) { console.error(e); }
    }
  }, []);

  const handleWordTap = (character) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(character);
      utterance.lang = 'zh-CN';
      utterance.rate = 0.55; 
      window.speechSynthesis.speak(utterance);
    }
  };

  // Feature Component: Remove a word from the mistake box once mastered
  const removeMistake = (charToRemove) => {
    const updatedMistakes = mistakeBox.filter(item => item.word !== charToRemove);
    setMistakeBox(updatedMistakes);
    localStorage.setItem('sjkc_mistake_box', JSON.stringify(updatedMistakes));
  };

  const clearMistakeBox = () => {
    setMistakeBox([]);
    localStorage.removeItem('sjkc_mistake_box');
  };

  const evaluateTrophyCase = (historyList) => {
    let badges = [];
    if (historyList.length > 0) badges.push({ code: 'FIRST_STEPS', icon: '🚀', name: 'First Steps', desc: 'Completed 1 practice run!' });
    const hasPerfectScore = historyList.some(run => run.overall >= 95);
    if (hasPerfectScore) badges.push({ code: 'PINYIN_HERO', icon: '👑', name: 'Pinyin Hero', desc: 'Scored 95+ on an attempt!' });
    if (historyList.length >= 4) badges.push({ code: 'STREAK_CHAMP', icon: '🔥', name: 'Consistency Champ', desc: 'Practiced 4+ times total!' });
    setUnlockedBadges(badges);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsOcrLoading(true);
    setEvaluatedWords([]);
    setScores(null);

    try {
      const worker = await createWorker('chi_sim');
      const { data: { text } } = await worker.recognize(file);
      await worker.terminate();

      if (text && text.trim().length > 0) {
        let cleanedText = text
          .replace(/[a-zA-Z0-9]/g, "")
          .replace(/[\[\]\(\)\{\}\||_]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (cleanedText.length > 0) setEssay(cleanedText);
      }
    } catch (error) { console.error(error); } 
    finally {
      setIsOcrLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const saveToHistory = (overallScore, accuracyScore, evaluatedItems) => {
    const newAttempt = {
      id: Date.now(),
      date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      textSnippet: essay.substring(0, 8) + (essay.length > 8 ? "..." : ""),
      overall: overallScore,
      accuracy: accuracyScore
    };
    const updatedHistory = [newAttempt, ...practiceHistory].slice(0, 5);
    setPracticeHistory(updatedHistory);
    localStorage.setItem('sjkc_practice_history', JSON.stringify(updatedHistory));
    evaluateTrophyCase(updatedHistory);

    // Feature Component: Process and collect newly generated reading errors
    const currentMistakes = [...mistakeBox];
    evaluatedItems.forEach(item => {
      if (item.errorType !== 'None' || item.accuracy < 80) {
        // Prevent storing identical character duplicates
        if (!currentMistakes.some(m => m.word === item.word)) {
          currentMistakes.push({ word: item.word, pinyin: item.pinyin });
        }
      }
    });
    setMistakeBox(currentMistakes);
    localStorage.setItem('sjkc_mistake_box', JSON.stringify(currentMistakes));
  };

  const clearHistory = () => {
    setPracticeHistory([]);
    setUnlockedBadges([]);
    localStorage.removeItem('sjkc_practice_history');
  };

  const handleListen = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(essay);
      utterance.lang = 'zh-CN';
      utterance.rate = speechSpeed;
      window.speechSynthesis.speak(utterance);
    }
  };

  const startRecording = async () => {
    try {
      audioBuffersRef.current = [];
      setEvaluatedWords([]);
      setScores(null);
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
        setRecordedAudioUrl(null);
      }

      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true, noiseSuppression: true } 
      });
      streamRef.current = stream;

      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      const source = audioContextRef.current.createMediaStreamSource(stream);
      processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      processorRef.current.onaudioprocess = (e) => {
        audioBuffersRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };

      source.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);
      setIsRecording(true);
    } catch (err) { console.error(err); }
  };

  const stopRecording = async () => {
    if (!isRecording) return;
    setIsRecording(false);
    setIsLoading(true);

    if (processorRef.current) processorRef.current.disconnect();
    if (audioContextRef.current) audioContextRef.current.close();
    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());

    const mergedBuffer = flattenBuffers(audioBuffersRef.current);
    const wavBlob = encodeWAV(mergedBuffer, 16000);
    setRecordedAudioUrl(URL.createObjectURL(wavBlob));

    await sendToAssessment(wavBlob);
    setIsLoading(false);
  };

  const flattenBuffers = (chunks) => {
    let totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
    let result = new Float32Array(totalLength);
    let offset = 0;
    for (let chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
    return result;
  };

  const encodeWAV = (samples, sampleRate) => {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (v, o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);
    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      let s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return new Blob([view], { type: 'audio/wav' });
  };

  const sendToAssessment = async (audioBlob) => {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.wav');
    formData.append('text', essay);

    try {
      // FIX: Point straight to your permanent cloud backend!
      const response = await fetch('https://chinese-tracker-backend.onrender.com/api/assess', { 
        method: 'POST', 
        body: formData 
      });
      
      const data = await response.json();
      if (response.ok && data && Array.isArray(data.words)) {
        setScores({ accuracy: data.accuracyScore, overall: data.pronunciationScore });
        setEvaluatedWords(data.words); 
        saveToHistory(data.pronunciationScore, data.accuracyScore, data.words);
      } else {
        setScores({ accuracy: 0, overall: 0 });
      }
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div style={{ padding: '2rem 1.5rem', fontFamily: '"Comic Sans MS", "Chalkboard SE", sans-serif', maxWidth: '850px', margin: '0 auto', backgroundColor: '#fdfbf7', minHeight: '100vh', borderRadius: '24px' }}>
      
      {/* Header Panel */}
      <header style={{ backgroundColor: '#ffde6a', padding: '1.5rem', borderRadius: '20px', boxShadow: '0 8px 0px #e0c253', marginBottom: '2.5rem', position: 'relative', border: '3px solid #4a3710' }}>
        <div style={{ position: 'absolute', top: '-15px', right: '15px', backgroundColor: '#ff7675', color: 'white', padding: '4px 12px', borderRadius: '12px', fontSize: '0.85rem', fontWeight: 'bold', border: '2px solid #4a3710' }}>
          ⭐ Practice Zone ⭐
        </div>
        <h2 style={{ margin: 0, fontSize: '2rem', color: '#4a3710', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <BookOpen size={32} /> 拼音 Hero! Pronunciation Tracker
        </h2>
        <p style={{ margin: '0.5rem 0 0', color: '#6d531d', fontSize: '1.05rem', fontWeight: 'bold' }}>Collect score stars, practice tricky sounds, and clear out your mistake box!</p>
      </header>
      
      <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" style={{ display: 'none' }} />

      {/* Main Text Input Frame */}
      <div style={{ marginBottom: '0.5rem', position: 'relative' }}>
        <textarea 
          rows="4" 
          style={{ width: '100%', padding: '1rem', borderRadius: '18px', border: '3px solid #4a3710', fontSize: '1.3rem', lineHeight: '2rem', fontFamily: 'inherit', boxShadow: '5px 5px 0px #cbd5e1', backgroundColor: '#ffffff', color: '#334155' }}
          value={essay} 
          onChange={(e) => { setEssay(e.target.value); setEvaluatedWords([]); setScores(null); setRecordedAudioUrl(null); }}
          disabled={isRecording || isLoading || isOcrLoading}
        />
        {isOcrLoading && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(255,255,255,0.9)', borderRadius: '18px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
            <Loader2 className="animate-spin" size={36} color="#ff7675" />
            <span style={{ fontSize: '1.1rem', fontWeight: 'bold', color: '#4a3710' }}>Reading your worksheet... 🕵️‍♂️</span>
          </div>
        )}
      </div>

      {/* Action Pills */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.8rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ffffff', fontWeight: 'bold', fontSize: '0.95rem', background: '#2dbc6f', padding: '0.5rem 1rem', borderRadius: '25px', border: '2px solid #1e7e4a', boxShadow: '0 4px 0 #1e7e4a' }}>
          <Hash size={16} />
          <span>{wordCount} Magic Words</span>
        </div>
        
        <button 
          onClick={() => fileInputRef.current.click()} 
          disabled={isRecording || isLoading || isOcrLoading}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ffffff', fontWeight: 'bold', fontSize: '0.95rem', background: '#a55eea', border: '2px solid #7030b2', padding: '0.5rem 1rem', borderRadius: '25px', boxShadow: '0 4px 0 #7030b2', cursor: 'pointer' }}
        >
          <ImageIcon size={16} />
          <span>📸 Scan Sheet Photo</span>
        </button>

        <button
          onClick={() => setSpeechSpeed(prev => prev === 0.75 ? 0.50 : 0.75)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#4a3710', fontWeight: 'bold', fontSize: '0.95rem', background: '#fff', border: '2px solid #4a3710', padding: '0.5rem 1rem', borderRadius: '25px', boxShadow: '0 4px 0 #4a3710', cursor: 'pointer' }}
        >
          <span>{speechSpeed === 0.75 ? '🐇 Normal Speed' : '🐢 Slow Shadowing'}</span>
        </button>
      </div>

      {/* Controller Toolbar Actions */}
      <div style={{ display: 'flex', gap: '1.2rem', marginBottom: '2.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={handleListen} disabled={isRecording || isLoading || isOcrLoading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.8rem 1.4rem', borderRadius: '14px', background: '#74b9ff', color: 'white', border: '3px solid #2d70b3', boxShadow: '0 5px 0 #2d70b3', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.05rem' }}>
          <Volume2 size={20}/> Read Aloud 🎧
        </button>
        
        {!isRecording ? (
          <button onClick={startRecording} disabled={isLoading || isOcrLoading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.8rem 1.4rem', borderRadius: '14px', background: '#ff7675', color: 'white', border: '3px solid #b33939', boxShadow: '0 5px 0 #b33939', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.05rem' }}>
            <Mic size={20}/> Record Me! 🎤
          </button>
        ) : (
          <button onClick={stopRecording} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.8rem 1.4rem', borderRadius: '14px', background: '#ff4757', color: 'white', border: '3px solid #8f1d26', boxShadow: '0 5px 0 #8f1d26', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.05rem' }} className="animate-pulse">
            <Square size={20}/> Stop Recording 🛑
          </button>
        )}

        {recordedAudioUrl && !isRecording && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fff3cd', padding: '0.4rem 1rem', borderRadius: '12px', border: '2px solid #ffeeba' }}>
            <span style={{ fontSize: '0.9rem', color: '#856404', fontWeight: 'bold' }}>Play Voice:</span>
            <audio src={recordedAudioUrl} controls style={{ height: '32px', maxWidth: '200px' }} />
          </div>
        )}
      </div>

      {/* Main Display Playground View Canvas */}
      <div style={{ padding: '2.5rem 2rem', background: '#ffffff', borderRadius: '24px', border: '3px solid #4a3710', display: 'flex', flexWrap: 'wrap', gap: '2rem 1.2rem', minHeight: '160px', marginBottom: '2.5rem', boxShadow: '6px 6px 0px #cbd5e1' }}>
        {isLoading ? (
          <span style={{ color: '#64748b', fontSize: '1.2rem', fontStyle: 'italic', fontWeight: 'bold' }}>Calculating your scores... ✨</span>
        ) : !evaluatedWords || evaluatedWords.length === 0 ? (
          essay.split("").map((char, index) => (
            <div key={index} onClick={() => handleWordTap(char)} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', fontSize: '2.2rem', fontWeight: 'bold', color: '#475569', cursor: 'pointer', borderBottom: '2px dashed #cbd5e1', padding: '0 2px' }}>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', height: '18px', fontWeight: 'normal' }}>💡</span>
              <span>{char}</span>
            </div>
          ))
        ) : (
          evaluatedWords.map((item, index) => {
            let color = '#475569'; let bg = 'transparent';
            if (item.errorType === 'None' && item.accuracy >= 80) { color = '#155724'; bg = '#d4edda'; } 
            else { color = '#721c24'; bg = '#f8d7da'; }
            
            return (
              <div key={index} onClick={() => handleWordTap(item.word)} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', minWidth: '55px', backgroundColor: bg, border: '3px solid #4a3710', borderRadius: '12px', padding: '6px', cursor: 'pointer', boxShadow: '0 4px 0 #4a3710' }}>
                <span style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#57606f', marginBottom: '4px', height: '22px' }}>{item.pinyin}</span>
                <span style={{ color: color, fontSize: '2.2rem', fontWeight: 'bold' }}>{item.word}</span>
              </div>
            );
          })
        )}
      </div>

      {/* Feature Upgrade Panel Block: The Mistake Box Canvas */}
      <div style={{ background: '#fff5f5', border: '3px solid #fc5c65', padding: '1.5rem', borderRadius: '24px', marginBottom: '2.5rem', boxShadow: '6px 6px 0px #cbd5e1' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem' }}>
          <h3 style={{ margin: 0, color: '#c0392b', fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}>
            <AlertCircle color="#fc5c65" /> 📕 My Mistake Box (错题本)
          </h3>
          {mistakeBox.length > 0 && (
            <button onClick={clearMistakeBox} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
              <RotateCcw size={12} /> Empty Box
            </button>
          )}
        </div>

        {mistakeBox.length === 0 ? (
          <p style={{ margin: 0, color: '#7f8c8d', fontSize: '1rem', fontStyle: 'italic' }}>Your box is completely empty! Awesome job, no tricky words found! 🎖️</p>
        ) : (
          <div>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: '#7f8c8d', fontWeight: 'bold' }}>💡 Tap a card to hear it, or click the green checkmark once you've mastered it!</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
              {mistakeBox.map((item, idx) => (
                <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#ffffff', border: '2px solid #fc5c65', borderRadius: '12px', padding: '0.4rem 0.60rem', boxShadow: '0 4px 0 #fc5c65', position: 'relative' }}>
                  {/* Tap-to-hear vocabulary card trigger */}
                  <div onClick={() => handleWordTap(item.word)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', minWidth: '40px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#7f8c8d', marginBottom: '2px' }}>{item.pinyin}</span>
                    <span style={{ fontSize: '1.6rem', fontWeight: 'bold', color: '#c0392b' }}>{item.word}</span>
                  </div>
                  {/* Mastered / Delete checkbox button */}
                  <button 
                    onClick={() => removeMistake(item.word)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#2dbc6f', padding: '4px', display: 'flex', alignItems: 'center' }}
                    title="I learned this word!"
                  >
                    <CheckCircle size={20} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row Layout Panel Splitting */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {scores && !isLoading && (
            <div style={{ background: scores.overall >= 80 ? '#d4edda' : '#fff3cd', border: '3px solid #4a3710', padding: '1.5rem', borderRadius: '18px', display: 'flex', alignItems: 'center', gap: '1.2rem', boxShadow: '4px 4px 0 #cbd5e1' }}>
              <Award size={48} color={scores.overall >= 80 ? '#28a745' : '#ffc107'} />
              <div>
                <h4 style={{ margin: 0, color: '#4a3710', fontSize: '1.3rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  {scores.overall >= 80 ? '🎉 Amazing Run!' : '✨ Keep Going!'} <Sparkles size={16} />
                </h4>
                <p style={{ margin: '0.4rem 0 0', fontSize: '1.1rem', color: '#4a3710', lineHeight: '1.6rem' }}>
                  Attempt Score: <strong style={{ fontSize: '1.4rem', color: '#2563eb' }}>{scores.overall} / 100</strong> <br />
                  Syllable Track: <strong>{scores.accuracy}%</strong>
                </p>
              </div>
            </div>
          )}

          <div style={{ background: '#ffffff', border: '3px solid #4a3710', padding: '1.5rem', borderRadius: '18px', boxShadow: '4px 4px 0 #cbd5e1' }}>
            <h4 style={{ margin: '0 0 1rem 0', color: '#4a3710', fontSize: '1.2rem', fontWeight: 'bold' }}>🏆 Earned Badges Log</h4>
            {unlockedBadges.length === 0 ? (
              <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.95rem', fontStyle: 'italic' }}>No badges unlocked yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {unlockedBadges.map(badge => (
                  <div key={badge.code} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 0.75rem', background: '#fffbeb', border: '2px solid #fde68a', borderRadius: '12px' }}>
                    <span style={{ fontSize: '1.8rem' }}>{badge.icon}</span>
                    <div>
                      <div style={{ fontWeight: 'bold', color: '#78350f', fontSize: '0.95rem' }}>{badge.name}</div>
                      <div style={{ color: '#92400e', fontSize: '0.8rem' }}>{badge.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* History Log */}
        <div style={{ background: '#ffffff', border: '3px solid #4a3710', padding: '1.5rem', borderRadius: '18px', boxShadow: '4px 4px 0 #cbd5e1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h4 style={{ margin: 0, color: '#4a3710', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}>
              <History size={20} color="#ff7675" /> Recent Score Runs
            </h4>
            {practiceHistory.length > 0 && (
              <button onClick={clearHistory} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.2rem', fontWeight: 'bold' }}>
                <RotateCcw size={12} /> Clear Log
              </button>
            )}
          </div>
          
          {practiceHistory.length === 0 ? (
            <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.95rem', fontStyle: 'italic' }}>Practice scores stack here.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {practiceHistory.map((run) => (
                <div key={run.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 1rem', background: '#fdfbf7', borderRadius: '10px', fontSize: '1rem', border: '2px solid #e2e8f0' }}>
                  <span style={{ color: '#747d8c', fontSize: '0.85rem', fontWeight: 'bold' }}>{run.date}</span>
                  <span style={{ fontWeight: 'bold', color: '#2f3542' }}>"{run.textSnippet}"</span>
                  <span style={{ fontWeight: 'bold', color: run.overall >= 80 ? '#2ed573' : '#ff4757', backgroundColor: run.overall >= 80 ? '#e3fcef' : '#ffe9ec', padding: '2px 10px', borderRadius: '20px' }}>
                    🏅 {run.overall}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}