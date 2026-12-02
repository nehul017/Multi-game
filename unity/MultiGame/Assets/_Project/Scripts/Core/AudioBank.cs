using System;
using UnityEngine;

namespace MultiGame.Core
{
    public class AudioBank : MonoBehaviour
    {
        AudioSource source;
        AudioClip click;
        AudioClip win;
        AudioClip fail;
        public bool SoundOn = true;

        void Awake()
        {
            source = gameObject.AddComponent<AudioSource>();
            source.playOnAwake = false;
            click = Tone(880, 0.05f);
            win = Tone(660, 0.18f);
            fail = Tone(180, 0.22f);
            SoundOn = PlayerPrefs.GetInt("mg_sound", 1) == 1;
        }

        public void SetEnabled(bool on)
        {
            SoundOn = on;
            PlayerPrefs.SetInt("mg_sound", on ? 1 : 0);
        }

        public void Play(string cue)
        {
            if (!SoundOn || source == null) return;
            if (cue == "win") source.PlayOneShot(win, 0.35f);
            else if (cue == "fail") source.PlayOneShot(fail, 0.35f);
            else source.PlayOneShot(click, 0.25f);
        }

        static AudioClip Tone(float freq, float seconds)
        {
            var sampleRate = 44100;
            var count = Mathf.CeilToInt(sampleRate * seconds);
            var clip = AudioClip.Create("tone", count, 1, sampleRate, false);
            var data = new float[count];
            for (var i = 0; i < count; i++)
            {
                var envelope = 1f - (float)i / count;
                data[i] = Mathf.Sin(2f * Mathf.PI * freq * i / sampleRate) * envelope * 0.4f;
            }
            clip.SetData(data, 0);
            return clip;
        }
    }
}
