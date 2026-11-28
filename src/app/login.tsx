import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Button, TextInput, Text, Surface } from 'react-native-paper';
import { useAuthStore } from '../lib/store';
import { colors, fonts } from '../theme';
import { useRouter } from 'expo-router';
import { showAlert } from '../lib/dialogs';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { setOfflineMode } = useAuthStore();
  const router = useRouter();

  function getFriendlyErrorMessage(err: any): string {
    const raw = (err?.message || String(err || '')).toLowerCase();
    if (
      raw.includes('unknownhostexception') ||
      raw.includes('unable to resolve host') ||
      raw.includes('fetch failed') ||
      raw.includes('network request failed') ||
      raw.includes('failed to fetch') ||
      raw.includes('enotfound') ||
      raw.includes('econnrefused')
    ) {
      return 'Não foi possível ligar ao servidor. A base de dados pode estar em pausa ou sem ligação à internet.\n\nPode tocar em "Modo Local" para continuar offline com os dados guardados neste dispositivo.';
    }
    if (raw.includes('invalid login credentials') || raw.includes('invalid_grant')) {
      return 'Email ou palavra-passe incorretos.';
    }
    if (raw.includes('email not confirmed')) {
      return 'O seu email ainda não foi confirmado. Verifique a sua caixa de correio.';
    }
    return err?.message || 'Ocorreu um erro ao tentar iniciar sessão.';
  }

  async function signInWithEmail() {
    if (!email.trim() || !password) {
      showAlert('Aviso', 'Por favor preencha o email e a palavra-passe.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password,
      });

      // On success, onAuthStateChange in the root layout navigates away and PowerSync connects.
      if (error) showAlert('Erro de Ligação', getFriendlyErrorMessage(error));
    } catch (err: any) {
      showAlert('Erro de Ligação', getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function handleContinueOffline() {
    setOfflineMode(true);
    router.replace('/');
  }

  return (
    <Surface style={styles.container}>
      <Text style={styles.title}>Tommymoto</Text>
      <Text style={styles.subtitle}>Your vehicles, refuels and services</Text>

      {/* Credentials form container configured for Android/Bitwarden autofill */}
      <View style={styles.formContainer}>
        <View style={styles.verticallySpaced}>
          <TextInput
            mode="outlined"
            label="Email"
            left={<TextInput.Icon icon="email" />}
            onChangeText={(text) => setEmail(text)}
            value={email}
            placeholder="email@address.com"
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            importantForAutofill="yes"
            nativeID="email"
            id="email"
            accessibilityLabel="Email"
          />
        </View>
        <View style={styles.verticallySpaced}>
          <TextInput
            mode="outlined"
            label="Password"
            left={<TextInput.Icon icon="lock" />}
            onChangeText={(text) => setPassword(text)}
            value={password}
            secureTextEntry={!showPassword}
            right={
              <TextInput.Icon 
                icon={showPassword ? "eye" : "eye-off"} 
                onPress={() => setShowPassword(!showPassword)} 
              />
            }
            placeholder="Password"
            autoCapitalize="none"
            textContentType="password"
            autoComplete="password"
            autoCorrect={false}
            importantForAutofill="yes"
            nativeID="password"
            id="password"
            accessibilityLabel="Password"
          />
        </View>
      </View>

      <View style={[styles.verticallySpaced, styles.mt20]}>
        <Button mode="contained" loading={loading} disabled={loading} onPress={signInWithEmail}>
          Sign in
        </Button>
      </View>
      <View style={[styles.verticallySpaced, styles.mt10]}>
        <Button mode="contained-tonal" icon="database" onPress={handleContinueOffline}>
          Entrar em Modo Local (Offline)
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  title: {
    textAlign: 'center',
    fontFamily: fonts.displayBold,
    fontSize: 34,
    color: colors.text,
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 36,
    marginTop: 4,
    fontFamily: fonts.body,
    color: colors.muted,
  },
  formContainer: {
    width: '100%',
  },
  verticallySpaced: {
    paddingTop: 4,
    paddingBottom: 4,
    alignSelf: 'stretch',
  },
  mt20: {
    marginTop: 20,
  },
  mt10: {
    marginTop: 10,
  },
});
