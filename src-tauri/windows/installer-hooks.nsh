; Ganci dell'installer di Editor CAA (M12). Alla disinstallazione si può scegliere di eliminare anche le
; impostazioni e i documenti: due domande separate, ognuna con «No» come risposta di partenza. Non si chiede mai (e
; non si cancella mai niente) durante un aggiornamento e nelle disinstallazioni silenziose. La biblioteca nel Drive non
; si tocca: sta fuori da questo computer.

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    IfSilent caa_fine_dati

    ; Impostazioni: memoria delle scelte, simboli personali, copia della biblioteca, correzioni raccolte.
    ${If} "$APPDATA" != ""
      IfFileExists "$APPDATA\Editor CAA\*.*" 0 caa_senza_impostazioni
        MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Vuoi eliminare anche le impostazioni di Editor CAA?$\r$\n$\r$\nSono la memoria delle tue scelte, i tuoi simboli personali, la copia della biblioteca e le correzioni raccolte, nella cartella:$\r$\n$APPDATA\Editor CAA$\r$\n$\r$\nNon si può annullare." IDNO caa_senza_impostazioni
          RMDir /r "$APPDATA\Editor CAA"
    ${EndIf}
    caa_senza_impostazioni:

    ; Documenti: la cartella CAA dentro «Documenti» (anche quella vecchia nel profilo, se è un'altra).
    ${If} "$DOCUMENTS" != ""
      IfFileExists "$DOCUMENTS\CAA\*.*" caa_chiedi_documenti 0
    ${EndIf}
    ${If} "$PROFILE" != ""
      IfFileExists "$PROFILE\Documents\CAA\*.*" caa_chiedi_documenti caa_fine_dati
    ${EndIf}
    Goto caa_fine_dati
    caa_chiedi_documenti:
      MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Vuoi eliminare anche i tuoi documenti?$\r$\n$\r$\nSono le storie che hai scritto, nella cartella CAA dentro «Documenti». Eliminarli è definitivo: senza una copia le storie sono perse.$\r$\n$\r$\nLe storie pubblicate nella biblioteca del Drive non si toccano." IDNO caa_fine_dati
        ${If} "$DOCUMENTS" != ""
          RMDir /r "$DOCUMENTS\CAA"
        ${EndIf}
        ${If} "$PROFILE" != ""
          RMDir /r "$PROFILE\Documents\CAA"
        ${EndIf}
    caa_fine_dati:
  ${EndIf}
!macroend
